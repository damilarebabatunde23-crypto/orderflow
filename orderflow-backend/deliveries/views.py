from decimal import Decimal
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from businesses.models import BusinessMembership
from core.audit import log_audit
from core.permissions import (
    HasBusinessPermission,
    IsBusinessMember,
    TenantScopedMixin,
    get_user_membership,
    is_platform_super_admin,
)
from orders.models import Order, OrderItem, OrderStatusHistory
from products.models import Product, ProductVariation, StockMovement
from .models import Delivery, DeliveryProof
from .providers import get_logistics_adapter
from .serializers import DeliveryProofSerializer, DeliverySerializer


def sync_order_from_delivery(
    delivery: Delivery,
    actor=None,
    sync_fee: bool = False,
    note_override: str = "",
):
    order = delivery.order
    provider_label = dict(Delivery.ProviderType.choices).get(
        delivery.provider_type, delivery.provider_type
    )
    order.courier_name = delivery.rider_name or provider_label
    order.tracking_number = delivery.external_provider_ref or delivery.delivery_number
    if delivery.delivery_address:
        order.delivery_address = delivery.delivery_address
    if delivery.estimated_delivery_date is not None:
        order.estimated_delivery_date = delivery.estimated_delivery_date

    target_order_status = None
    if delivery.status == Delivery.Status.ASSIGNED:
        if order.status in (
            Order.Status.NEW_ORDER,
            Order.Status.AWAITING_CONFIRMATION,
            Order.Status.PENDING,
            Order.Status.CONFIRMED,
            Order.Status.PROCESSING,
        ):
            target_order_status = Order.Status.READY_FOR_DISPATCH
    elif delivery.status in (Delivery.Status.PICKED_UP, Delivery.Status.IN_TRANSIT):
        target_order_status = Order.Status.OUT_FOR_DELIVERY
    elif delivery.status == Delivery.Status.DELIVERED:
        target_order_status = Order.Status.DELIVERED
    elif delivery.status == Delivery.Status.FAILED:
        if order.status not in (
            Order.Status.CANCELLED,
            Order.Status.RETURNED,
            Order.Status.REFUNDED,
            Order.Status.DELIVERED,
        ):
            target_order_status = Order.Status.ON_HOLD
    elif delivery.status == Delivery.Status.RETURNED:
        target_order_status = Order.Status.RETURNED
        if not order.stock_restored:
            for item in OrderItem.objects.filter(order=order):
                if not item.product_id:
                    continue
                prod = Product.objects.select_for_update().filter(pk=item.product_id).first()
                if not prod:
                    continue
                var = None
                if item.variation_id:
                    var = (
                        ProductVariation.objects.select_for_update()
                        .filter(pk=item.variation_id, product=prod)
                        .first()
                    )
                    if var:
                        var.stock_quantity += item.quantity
                        var.save(update_fields=["stock_quantity"])
                prev_qty = prod.stock_quantity
                new_qty = prev_qty + item.quantity
                prod.stock_quantity = new_qty
                prod.save(update_fields=["stock_quantity", "updated_at"])
                StockMovement.objects.create(
                    business=order.business,
                    product=prod,
                    variation=var,
                    delta=item.quantity,
                    previous_quantity=prev_qty,
                    new_quantity=new_qty,
                    reason=StockMovement.Reason.RETURN,
                    reference=order.order_number,
                    note=f"Delivery returned ({delivery.delivery_number})",
                    actor=actor,
                )
            order.stock_restored = True

    old_order_status = order.status
    if target_order_status and target_order_status != old_order_status:
        order.status = target_order_status

    if sync_fee and order.delivery_fee != delivery.delivery_charge:
        order.delivery_fee = delivery.delivery_charge
        order.save()
        order.recalculate_totals(save=True)
        order.sync_payment_status(save=True)
    else:
        order.save()

    if target_order_status and target_order_status != old_order_status:
        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_order_status,
            to_status=target_order_status,
            changed_by=actor,
            note=note_override or f"Delivery {delivery.delivery_number}: {delivery.get_status_display()}",
        )


class DeliveryViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = (
        Delivery.objects.select_related(
            "business",
            "order",
            "order__customer",
            "assigned_rider",
            "created_by",
        )
        .prefetch_related("proofs", "proofs__uploaded_by")
        .all()
    )
    serializer_class = DeliverySerializer
    permission_classes = [IsBusinessMember]
    filterset_fields = ["status", "provider_type", "assigned_rider", "order", "state"]
    search_fields = [
        "delivery_number",
        "order__order_number",
        "recipient_name",
        "recipient_phone",
        "rider_name",
        "rider_phone",
        "external_provider_ref",
        "delivery_address",
    ]
    ordering_fields = ["created_at", "estimated_delivery_date", "delivery_charge", "status"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user and user.is_authenticated and not is_platform_super_admin(user):
            business = self.get_business()
            membership = get_user_membership(user, business)
            # Delivery Personnel role strictly views ONLY their assigned deliveries
            if membership and membership.role == BusinessMembership.Role.DELIVERY:
                qs = qs.filter(assigned_rider=user)
        return qs

    def get_permissions(self):
        if self.action in ("list", "retrieve", "summary", "riders"):
            return [HasBusinessPermission("deliveries.view")()]
        if self.action in ("create", "assign_rider", "destroy"):
            return [HasBusinessPermission("deliveries.assign")()]
        return [HasBusinessPermission("deliveries.update")()]

    @transaction.atomic
    def perform_create(self, serializer):
        business = self.get_business()
        order: Order = serializer.validated_data["order"]
        customer = order.customer

        defaults = {}
        if not serializer.validated_data.get("recipient_name"):
            defaults["recipient_name"] = customer.full_name
        if not serializer.validated_data.get("recipient_phone"):
            defaults["recipient_phone"] = customer.phone
        if not serializer.validated_data.get("delivery_address"):
            defaults["delivery_address"] = order.delivery_address or customer.shipping_address
        if not serializer.validated_data.get("state"):
            defaults["state"] = customer.state
        if not serializer.validated_data.get("city"):
            defaults["city"] = customer.city
        if "delivery_charge" not in serializer.validated_data:
            defaults["delivery_charge"] = order.delivery_fee
        if (
            serializer.validated_data.get("assigned_rider")
            or serializer.validated_data.get("rider_name")
        ) and "status" not in serializer.validated_data:
            defaults["status"] = Delivery.Status.ASSIGNED

        delivery = serializer.save(
            business=business,
            created_by=self.request.user,
            **defaults,
        )
        sync_fee = bool(self.request.data.get("sync_order_delivery_fee", True))
        sync_order_from_delivery(delivery, actor=self.request.user, sync_fee=sync_fee)

        log_audit(
            "delivery.created",
            request=self.request,
            business=business,
            obj=delivery,
            metadata={
                "delivery_number": delivery.delivery_number,
                "order_number": order.order_number,
                "status": delivery.status,
            },
        )

    @transaction.atomic
    def perform_update(self, serializer):
        delivery = serializer.save()
        sync_fee = bool(self.request.data.get("sync_order_delivery_fee", False))
        sync_order_from_delivery(delivery, actor=self.request.user, sync_fee=sync_fee)

    @action(detail=True, methods=["patch"], url_path="assign-rider")
    @transaction.atomic
    def assign_rider(self, request, pk=None):
        delivery = self.get_object()
        rider_id = request.data.get("assigned_rider")

        if rider_id:
            membership = (
                BusinessMembership.objects.select_related("user")
                .filter(business=delivery.business, user_id=rider_id, is_active=True)
                .first()
            )
            if not membership:
                return Response(
                    {"detail": "Selected rider is not an active member of this workspace."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            delivery.assigned_rider = membership.user
            full = f"{membership.user.first_name} {membership.user.last_name}".strip()
            delivery.rider_name = request.data.get("rider_name") or full or membership.user.email
            delivery.rider_phone = (
                request.data.get("rider_phone")
                or getattr(membership.user, "phone", "")
                or delivery.rider_phone
            )
        elif "assigned_rider" in request.data and not rider_id:
            delivery.assigned_rider = None

        for field in (
            "rider_name",
            "rider_phone",
            "rider_vehicle",
            "provider_type",
            "external_provider_ref",
            "estimated_delivery_date",
        ):
            if field in request.data:
                val = request.data.get(field)
                setattr(
                    delivery,
                    field,
                    val if val else (None if field == "estimated_delivery_date" else ""),
                )

        if "rider_payout_cost" in request.data and request.data.get("rider_payout_cost") not in ("", None):
            delivery.rider_payout_cost = Decimal(str(request.data["rider_payout_cost"]))

        if delivery.status in (Delivery.Status.PENDING_ASSIGNMENT, Delivery.Status.FAILED):
            if delivery.assigned_rider or delivery.rider_name or delivery.external_provider_ref:
                delivery.status = Delivery.Status.ASSIGNED

        delivery.save()
        sync_order_from_delivery(
            delivery,
            actor=request.user,
            note_override=f"Assigned dispatch to {delivery.rider_name or delivery.get_provider_type_display()}",
        )
        log_audit(
            "delivery.rider_assigned",
            request=request,
            business=delivery.business,
            obj=delivery,
            metadata={
                "delivery_number": delivery.delivery_number,
                "assigned_rider": str(delivery.assigned_rider_id) if delivery.assigned_rider_id else None,
                "rider_name": delivery.rider_name,
            },
        )
        fresh = self.get_queryset().get(pk=delivery.pk)
        return Response(DeliverySerializer(fresh, context={"request": request}).data)

    @action(detail=True, methods=["patch"], url_path="update-status")
    @transaction.atomic
    def update_status(self, request, pk=None):
        delivery = self.get_object()
        new_status = (request.data.get("status") or "").strip()
        note = (request.data.get("note") or "").strip()
        valid_choices = {c[0] for c in Delivery.Status.choices}
        if new_status not in valid_choices:
            return Response(
                {"detail": f"Invalid delivery status. Choices: {sorted(valid_choices)}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        if new_status in (Delivery.Status.PICKED_UP, Delivery.Status.IN_TRANSIT) and not delivery.dispatched_at:
            delivery.dispatched_at = now
        if new_status == Delivery.Status.DELIVERED:
            delivery.delivered_at = now
            delivery.attempts_count = max(delivery.attempts_count, 1)
            delivery.failure_reason = ""
        if new_status == Delivery.Status.FAILED:
            delivery.failed_at = now
            delivery.attempts_count += 1
            delivery.failure_reason = (
                request.data.get("failure_reason") or note or "Delivery attempt unsuccessful"
            )

        old_status = delivery.status
        delivery.status = new_status
        delivery.save()
        sync_order_from_delivery(delivery, actor=request.user, note_override=note)

        log_audit(
            "delivery.status_changed",
            request=request,
            business=delivery.business,
            obj=delivery,
            metadata={
                "delivery_number": delivery.delivery_number,
                "from_status": old_status,
                "to_status": new_status,
            },
        )
        fresh = self.get_queryset().get(pk=delivery.pk)
        return Response(DeliverySerializer(fresh, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="record-failure")
    @transaction.atomic
    def record_failure(self, request, pk=None):
        delivery = self.get_object()
        reason = (request.data.get("failure_reason") or "").strip()
        if len(reason) < 3:
            return Response(
                {"detail": "Provide a clear failure_reason (at least 3 characters)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        delivery.status = Delivery.Status.FAILED
        delivery.failed_at = timezone.now()
        delivery.failure_reason = reason
        delivery.attempts_count += 1
        delivery.save()

        sync_order_from_delivery(
            delivery,
            actor=request.user,
            note_override=f"Failed delivery attempt #{delivery.attempts_count}: {reason}",
        )
        log_audit(
            "delivery.failed",
            request=request,
            business=delivery.business,
            obj=delivery,
            metadata={
                "delivery_number": delivery.delivery_number,
                "attempts_count": delivery.attempts_count,
                "failure_reason": reason,
            },
        )
        fresh = self.get_queryset().get(pk=delivery.pk)
        return Response(DeliverySerializer(fresh, context={"request": request}).data)

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-proof",
        parser_classes=[parsers.MultiPartParser, parsers.FormParser],
    )
    @transaction.atomic
    def upload_proof(self, request, pk=None):
        """Upload photographic proof of delivery directly from device (no URL input)."""
        delivery = self.get_object()
        serializer = DeliveryProofSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        proof = serializer.save(delivery=delivery, uploaded_by=request.user)

        mark_delivered = str(request.data.get("mark_delivered", "true")).lower() in (
            "true",
            "1",
            "yes",
        )
        if mark_delivered and delivery.status != Delivery.Status.DELIVERED:
            delivery.status = Delivery.Status.DELIVERED
            delivery.delivered_at = timezone.now()
            delivery.attempts_count = max(delivery.attempts_count, 1)
            delivery.failure_reason = ""
            delivery.save()
            received_by = proof.recipient_received_by or delivery.recipient_name or "Recipient"
            sync_order_from_delivery(
                delivery,
                actor=request.user,
                note_override=f"Delivered — Proof uploaded (Received by: {received_by})",
            )

        log_audit(
            "delivery.proof_uploaded",
            request=request,
            business=delivery.business,
            obj=delivery,
            metadata={
                "delivery_number": delivery.delivery_number,
                "proof_id": str(proof.id),
                "mark_delivered": mark_delivered,
            },
        )
        return Response(
            DeliveryProofSerializer(proof, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"proofs/(?P<proof_id>[0-9a-f-]+)",
    )
    def delete_proof(self, request, pk=None, proof_id=None):
        delivery = self.get_object()
        proof = get_object_or_404(DeliveryProof, id=proof_id, delivery=delivery)
        proof.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["get"], url_path="riders")
    def riders(self, request):
        """Return active workspace dispatch riders for assignment dropdowns."""
        business = self.get_business()
        if not business:
            return Response([])
        memberships = BusinessMembership.objects.select_related("user").filter(
            business=business,
            is_active=True,
            role__in=[
                BusinessMembership.Role.DELIVERY,
                BusinessMembership.Role.MANAGER,
                BusinessMembership.Role.OWNER,
            ],
        )
        data = [
            {
                "user_id": str(m.user_id),
                "name": (
                    f"{m.user.first_name} {m.user.last_name}".strip() or m.user.email
                ),
                "email": m.user.email,
                "phone": getattr(m.user, "phone", "") or "",
                "role": m.role,
            }
            for m in memberships
        ]
        return Response(data)

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        qs = self.get_queryset()
        business = self.get_business()

        total_deliveries = qs.count()
        pending_assignment = qs.filter(status=Delivery.Status.PENDING_ASSIGNMENT).count()
        active_in_transit = qs.filter(
            status__in=[
                Delivery.Status.ASSIGNED,
                Delivery.Status.PICKED_UP,
                Delivery.Status.IN_TRANSIT,
            ]
        ).count()
        delivered_count = qs.filter(status=Delivery.Status.DELIVERED).count()
        failed_count = qs.filter(status=Delivery.Status.FAILED).count()

        total_charges = sum(
            (d.delivery_charge for d in qs.exclude(status=Delivery.Status.CANCELLED)),
            Decimal("0.00"),
        ).quantize(Decimal("0.01"))
        total_payout_costs = sum(
            (d.rider_payout_cost for d in qs.exclude(status=Delivery.Status.CANCELLED)),
            Decimal("0.00"),
        ).quantize(Decimal("0.01"))

        completed_durations_hrs = []
        for d in qs.filter(status=Delivery.Status.DELIVERED, delivered_at__isnull=False):
            start_ts = d.dispatched_at or d.created_at
            if start_ts and d.delivered_at >= start_ts:
                completed_durations_hrs.append(
                    (d.delivered_at - start_ts).total_seconds() / 3600.0
                )
        avg_completion_hours = (
            round(sum(completed_durations_hrs) / len(completed_durations_hrs), 2)
            if completed_durations_hrs
            else None
        )

        return Response(
            {
                "currency": business.currency if business else "NGN",
                "total_deliveries": total_deliveries,
                "pending_assignment": pending_assignment,
                "active_in_transit": active_in_transit,
                "delivered_count": delivered_count,
                "failed_count": failed_count,
                "total_delivery_charges": str(total_charges),
                "total_rider_payout_costs": str(total_payout_costs),
                "avg_completion_hours": avg_completion_hours,
                "gps_tracking_enabled": False,
            }
        )

    @action(detail=False, methods=["post"], url_path="bulk-assign")
    @transaction.atomic
    def bulk_assign(self, request):
        """Assign multiple deliveries to one workspace rider or external courier in a single batch."""
        delivery_ids = request.data.get("delivery_ids") or []
        rider_id = request.data.get("assigned_rider")
        rider_name = (request.data.get("rider_name") or "").strip()
        rider_phone = (request.data.get("rider_phone") or "").strip()

        if not isinstance(delivery_ids, list) or not delivery_ids:
            return Response(
                {"detail": "Provide a non-empty list of delivery_ids."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        rider_user = None
        if rider_id:
            membership = (
                BusinessMembership.objects.select_related("user")
                .filter(business=self.get_business(), user_id=rider_id, is_active=True)
                .first()
            )
            if not membership:
                return Response(
                    {"detail": "Selected rider is not an active member of this workspace."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            rider_user = membership.user
            rider_name = rider_name or (
                f"{rider_user.first_name} {rider_user.last_name}".strip() or rider_user.email
            )
            rider_phone = rider_phone or getattr(rider_user, "phone", "")

        qs = self.get_queryset().filter(id__in=delivery_ids)
        updated_count = 0
        for dlv in qs:
            dlv.assigned_rider = rider_user
            if rider_name:
                dlv.rider_name = rider_name
            if rider_phone:
                dlv.rider_phone = rider_phone
            if dlv.status in (Delivery.Status.PENDING_ASSIGNMENT, Delivery.Status.FAILED):
                dlv.status = Delivery.Status.ASSIGNED
            dlv.save()
            sync_order_from_delivery(dlv, actor=request.user)
            updated_count += 1

        return Response({"assigned_count": updated_count, "rider_name": rider_name})

    @action(detail=True, methods=["get"], url_path="provider-status")
    def provider_status(self, request, pk=None):
        """Returns pluggable 3PL adapter status without inventing fake GPS tracking."""
        delivery = self.get_object()
        adapter = get_logistics_adapter(delivery.provider_type)
        booking = adapter.book_shipment(delivery)
        return Response(
            {
                "provider": booking.provider,
                "is_live_api": booking.is_live_api,
                "gps_tracking_available": booking.gps_tracking_available,
                "waybill_reference": booking.waybill_reference,
                "message": booking.message,
            }
        )
