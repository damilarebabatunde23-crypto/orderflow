from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from core.audit import log_audit
from core.permissions import (
    IsBusinessMember,
    IsPlatformAdmin,
    TenantScopedMixin,
    is_platform_super_admin,
)
from .models import SupportTicket, TicketMessage
from .serializers import SupportTicketSerializer, TicketMessageSerializer


class SupportTicketViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = (
        SupportTicket.objects.select_related("business", "created_by")
        .prefetch_related("messages", "messages__sender")
        .all()
    )
    serializer_class = SupportTicketSerializer
    permission_classes = [IsBusinessMember]
    filterset_fields = ["status", "priority", "category"]
    search_fields = ["ticket_number", "subject", "description", "business__name"]

    def perform_create(self, serializer):
        business = self.get_business()
        ticket = serializer.save(business=business, created_by=self.request.user)
        log_audit(
            "support.ticket_created",
            request=self.request,
            business=business,
            obj=ticket,
            metadata={"ticket_number": ticket.ticket_number, "subject": ticket.subject},
        )

    @action(detail=True, methods=["post"], url_path="reply")
    def reply(self, request, pk=None):
        ticket = self.get_object()
        body = (request.data.get("body") or "").strip()
        if len(body) < 2:
            return Response(
                {"detail": "Reply message cannot be empty."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        is_admin = is_platform_super_admin(request.user)
        msg = TicketMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            body=body,
            is_admin_reply=is_admin,
        )
        if is_admin and ticket.status == SupportTicket.Status.OPEN:
            ticket.status = SupportTicket.Status.IN_PROGRESS
            ticket.save(update_fields=["status", "updated_at"])
        return Response(TicketMessageSerializer(msg).data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["patch"],
        url_path="set-status",
        permission_classes=[IsPlatformAdmin],
    )
    def set_status(self, request, pk=None):
        ticket = self.get_object()
        new_status = (request.data.get("status") or "").strip()
        valid = {c[0] for c in SupportTicket.Status.choices}
        if new_status not in valid:
            return Response(
                {"detail": f"Invalid status. Choices: {sorted(valid)}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ticket.status = new_status
        if new_status in (SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED):
            ticket.resolved_at = timezone.now()
        ticket.save(update_fields=["status", "resolved_at", "updated_at"])
        return Response(SupportTicketSerializer(ticket).data)
