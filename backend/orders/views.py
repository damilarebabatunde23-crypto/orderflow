import io
from decimal import Decimal
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from businesses.models import Business
from orderflow.permissions import IsBusinessMember, TenantScopedMixin
from .models import Order, OrderStatusHistory, PromoCode
from .serializers import (
    OrderCreateSerializer,
    OrderSerializer,
    PromoCodeSerializer,
    PublicOrderTrackingSerializer,
)


def build_receipt_pdf(order: Order) -> bytes:
    buffer = io.BytesIO()
    p = canvas.Canvas(buffer, pagesize=letter)
    width, height = letter

    # Purple header banner
    p.setFillColor(colors.HexColor("#5B21B6"))
    p.rect(0, height - 1.2 * inch, width, 1.2 * inch, fill=1, stroke=0)

    p.setFillColor(colors.white)
    p.setFont("Helvetica-Bold", 20)
    p.drawString(0.75 * inch, height - 0.65 * inch, order.business.name)
    p.setFont("Helvetica", 10)
    p.drawString(0.75 * inch, height - 0.9 * inch, "ORDER RECEIPT  |  Powered by OrderFlow")

    p.setFont("Helvetica-Bold", 12)
    p.drawRightString(width - 0.75 * inch, height - 0.65 * inch, f"Order #{order.order_number}")
    p.setFont("Helvetica", 9)
    p.drawRightString(
        width - 0.75 * inch,
        height - 0.9 * inch,
        order.created_at.strftime("%Y-%m-%d %H:%M UTC"),
    )

    y = height - 1.7 * inch
    p.setFillColor(colors.HexColor("#111827"))
    p.setFont("Helvetica-Bold", 11)
    p.drawString(0.75 * inch, y, "Customer Details")
    p.drawString(4.2 * inch, y, "Order Summary")

    y -= 0.25 * inch
    p.setFont("Helvetica", 10)
    p.drawString(0.75 * inch, y, f"Name: {order.customer.full_name}")
    p.drawString(4.2 * inch, y, f"Channel: {order.get_channel_display()}")
    y -= 0.2 * inch
    p.drawString(0.75 * inch, y, f"Phone: {order.customer.phone}")
    p.drawString(4.2 * inch, y, f"Status: {order.get_status_display()}")
    y -= 0.2 * inch
    if order.delivery_address:
        p.drawString(0.75 * inch, y, f"Address: {order.delivery_address[:50]}")
    p.drawString(4.2 * inch, y, f"Payment: {order.get_payment_status_display()}")

    y -= 0.45 * inch
    p.setFillColor(colors.HexColor("#F3F4F6"))
    p.rect(0.75 * inch, y - 0.08 * inch, width - 1.5 * inch, 0.3 * inch, fill=1, stroke=0)
    p.setFillColor(colors.HexColor("#374151"))
    p.setFont("Helvetica-Bold", 9)
    p.drawString(0.85 * inch, y, "ITEM")
    p.drawRightString(5.1 * inch, y, "QTY")
    p.drawRightString(6.3 * inch, y, "UNIT PRICE")
    p.drawRightString(width - 0.85 * inch, y, "TOTAL")

    y -= 0.3 * inch
    p.setFont("Helvetica", 10)
    p.setFillColor(colors.HexColor("#111827"))
    currency = order.business.currency
    for item in order.items.all():
        label = item.product_name
        if item.variation_name:
            label += f" ({item.variation_name})"
        p.drawString(0.85 * inch, y, label[:45])
        p.drawRightString(5.1 * inch, y, str(item.quantity))
        p.drawRightString(6.3 * inch, y, f"{currency} {item.unit_price}")
        p.drawRightString(width - 0.85 * inch, y, f"{currency} {item.line_total}")
        y -= 0.24 * inch

    y -= 0.2 * inch
    p.setStrokeColor(colors.HexColor("#E5E7EB"))
    p.line(4.5 * inch, y, width - 0.75 * inch, y)
    y -= 0.25 * inch

    totals = [
        ("Subtotal", f"{currency} {order.subtotal}"),
        (
            f"Discount{f' ({order.promo_code})' if order.promo_code else ''}",
            f"-{currency} {order.discount_total}",
        ),
    ]
    if order.tax_amount and order.tax_amount > Decimal("0.00"):
        totals.append(("Tax / VAT", f"{currency} {order.tax_amount}"))
    totals.extend(
        [
            ("Delivery Fee", f"{currency} {order.delivery_fee}"),
            ("Total", f"{currency} {order.total_amount}"),
            ("Amount Paid", f"{currency} {order.amount_paid}"),
            ("Balance Due", f"{currency} {order.balance_due}"),
        ]
    )
    for lbl, val in totals:
        p.setFont("Helvetica-Bold" if lbl in ("Total", "Balance Due") else "Helvetica", 10)
        p.drawString(4.5 * inch, y, lbl)
        p.drawRightString(width - 0.85 * inch, y, val)
        y -= 0.22 * inch

    p.setFont("Helvetica-Oblique", 9)
    p.setFillColor(colors.HexColor("#6B7280"))
    p.drawCentredString(
        width / 2,
        0.75 * inch,
        f"Thank you for shopping with {order.business.name}!",
    )

    p.showPage()
    p.save()
    return buffer.getvalue()


def build_packing_slip_pdf(order: Order) -> bytes:
    buffer = io.BytesIO()
    p = canvas.Canvas(buffer, pagesize=letter)
    width, height = letter

    p.setFillColor(colors.HexColor("#1E1B4B"))
    p.rect(0, height - 1.0 * inch, width, 1.0 * inch, fill=1, stroke=0)
    p.setFillColor(colors.white)
    p.setFont("Helvetica-Bold", 18)
    p.drawString(0.75 * inch, height - 0.62 * inch, f"PACKING SLIP — {order.order_number}")
    p.setFont("Helvetica", 10)
    p.drawRightString(width - 0.75 * inch, height - 0.62 * inch, order.business.name)

    y = height - 1.5 * inch
    p.setFillColor(colors.HexColor("#111827"))
    p.setFont("Helvetica-Bold", 11)
    p.drawString(0.75 * inch, y, "SHIP TO:")
    p.drawString(4.3 * inch, y, "DISPATCH INFO:")
    y -= 0.25 * inch
    p.setFont("Helvetica", 10)
    p.drawString(0.75 * inch, y, order.customer.full_name)
    p.drawString(4.3 * inch, y, f"Courier: {order.courier_name or 'Unassigned'}")
    y -= 0.2 * inch
    p.drawString(0.75 * inch, y, f"Phone: {order.customer.phone}")
    p.drawString(4.3 * inch, y, f"Tracking: {order.tracking_number or 'Pending'}")
    y -= 0.2 * inch
    p.drawString(0.75 * inch, y, (order.delivery_address or "Pickup / No address")[:55])
    p.drawString(4.3 * inch, y, f"Method: {order.delivery_method}")

    y -= 0.5 * inch
    p.setFillColor(colors.HexColor("#F3F4F6"))
    p.rect(0.75 * inch, y - 0.08 * inch, width - 1.5 * inch, 0.3 * inch, fill=1, stroke=0)
    p.setFillColor(colors.HexColor("#374151"))
    p.setFont("Helvetica-Bold", 9)
    p.drawString(0.85 * inch, y, "[  ] PACKED")
    p.drawString(2.0 * inch, y, "ITEM / VARIATION")
    p.drawRightString(width - 0.85 * inch, y, "QTY")

    y -= 0.32 * inch
    p.setFont("Helvetica", 10)
    p.setFillColor(colors.HexColor("#111827"))
    for item in order.items.all():
        label = item.product_name + (f" ({item.variation_name})" if item.variation_name else "")
        p.drawString(0.95 * inch, y, "[   ]")
        p.drawString(2.0 * inch, y, label[:55])
        p.drawRightString(width - 0.85 * inch, y, str(item.quantity))
        y -= 0.26 * inch

    if order.delivery_notes:
        y -= 0.3 * inch
        p.setFont("Helvetica-Bold", 10)
        p.drawString(0.75 * inch, y, "Delivery Notes:")
        y -= 0.2 * inch
        p.setFont("Helvetica", 10)
        p.drawString(0.75 * inch, y, order.delivery_notes[:90])

    p.showPage()
    p.save()
    return buffer.getvalue()


class PromoCodeViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = PromoCode.objects.all()
    serializer_class = PromoCodeSerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["code", "description"]
    filterset_fields = ["is_active", "discount_type"]

    @action(
        detail=False,
        methods=["post"],
        url_path="validate",
        permission_classes=[permissions.AllowAny],
    )
    def validate_code(self, request):
        slug = request.data.get("business_slug")
        code = (request.data.get("code") or "").strip().upper()
        subtotal = Decimal(str(request.data.get("subtotal") or "0"))
        if slug:
            business = get_object_or_404(Business, slug=slug, is_active=True)
        else:
            business = self.get_business()
        if not business or not code:
            return Response({"valid": False, "detail": "Provide a valid promo code."}, status=400)
        promo = PromoCode.objects.filter(business=business, code__iexact=code, is_active=True).first()
        if not promo:
            return Response({"valid": False, "detail": "Promo code not found."}, status=404)
        discount = promo.calculate_discount(subtotal)
        if discount <= Decimal("0.00"):
            return Response(
                {
                    "valid": False,
                    "detail": f"Minimum order of {business.currency} {promo.min_order_amount} required or code expired.",
                },
                status=400,
            )
        return Response(
            {
                "valid": True,
                "code": promo.code,
                "discount_type": promo.discount_type,
                "discount_value": str(promo.discount_value),
                "discount_amount": str(discount),
            }
        )


class OrderViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = (
        Order.objects.select_related("customer", "business")
        .prefetch_related("items", "payments", "status_history")
        .all()
    )
    serializer_class = OrderSerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["order_number", "customer__full_name", "customer__phone", "tracking_number", "courier_name"]
    filterset_fields = ["status", "payment_status", "channel", "customer"]
    ordering_fields = ["created_at", "total_amount", "status"]

    def create(self, request, *args, **kwargs):
        business = self.get_business()
        if not business:
            return Response(
                {"detail": "No active business context."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = OrderCreateSerializer(
            data=request.data,
            context={"business": business, "user": request.user},
        )
        serializer.is_valid(raise_exception=True)
        order = serializer.save()
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch"], url_path="update-status")
    def update_status(self, request, pk=None):
        order = self.get_object()
        new_status = request.data.get("status")
        note = request.data.get("note", "")
        valid_statuses = {c[0] for c in Order.Status.choices}
        if new_status not in valid_statuses:
            return Response(
                {"detail": f"Invalid status. Choices: {sorted(valid_statuses)}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        old_status = order.status
        order.status = new_status
        order.save(update_fields=["status", "updated_at"])
        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status=new_status,
            changed_by=request.user,
            note=note,
        )
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=["patch"], url_path="update-delivery")
    def update_delivery(self, request, pk=None):
        order = self.get_object()
        for field in ("courier_name", "tracking_number", "delivery_method", "delivery_address", "delivery_notes", "estimated_delivery_date"):
            if field in request.data:
                setattr(order, field, request.data[field] or (None if field == "estimated_delivery_date" else ""))
        mark_shipped = request.data.get("mark_shipped", False)
        if mark_shipped and order.status in (Order.Status.PENDING, Order.Status.CONFIRMED, Order.Status.PROCESSING):
            old_status = order.status
            order.status = Order.Status.SHIPPED
            OrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=Order.Status.SHIPPED,
                changed_by=request.user,
                note=f"Dispatched via {order.courier_name or 'courier'} ({order.tracking_number or 'no tracking'})",
            )
        order.save()
        return Response(OrderSerializer(order).data)

    @action(detail=False, methods=["get"], url_path="deliveries")
    def deliveries(self, request):
        qs = self.get_queryset().filter(
            status__in=[
                Order.Status.CONFIRMED,
                Order.Status.PROCESSING,
                Order.Status.SHIPPED,
                Order.Status.PENDING,
            ]
        )
        return Response(OrderSerializer(qs, many=True).data)

    @action(detail=True, methods=["get"], url_path="receipt")
    def receipt(self, request, pk=None):
        order = self.get_object()
        pdf_bytes = build_receipt_pdf(order)
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="receipt-{order.order_number}.pdf"'
        return response

    @action(detail=True, methods=["get"], url_path="packing-slip")
    def packing_slip(self, request, pk=None):
        order = self.get_object()
        pdf_bytes = build_packing_slip_pdf(order)
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="packing-slip-{order.order_number}.pdf"'
        return response


class PublicOrderTrackingView(APIView):
    """Public order tracking endpoint by order_number."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, order_number):
        order = get_object_or_404(
            Order.objects.select_related("business", "customer").prefetch_related(
                "items", "status_history"
            ),
            order_number__iexact=order_number.strip(),
        )
        return Response(PublicOrderTrackingSerializer(order).data)


class PublicOrderReceiptView(APIView):
    """Public downloadable PDF receipt for a tracked order."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, order_number):
        order = get_object_or_404(
            Order.objects.select_related("business", "customer").prefetch_related("items"),
            order_number__iexact=order_number.strip(),
        )
        pdf_bytes = build_receipt_pdf(order)
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="receipt-{order.order_number}.pdf"'
        return response
