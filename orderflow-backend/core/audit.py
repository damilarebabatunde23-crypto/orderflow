from .models import AuditLog


def get_client_ip(request) -> str | None:
    if not request:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_audit(
    action: str,
    request=None,
    actor=None,
    business=None,
    obj=None,
    metadata: dict | None = None,
) -> AuditLog:
    user = actor
    if user is None and request is not None and getattr(request, "user", None) and request.user.is_authenticated:
        user = request.user

    obj_type = obj.__class__.__name__ if obj is not None else ""
    obj_id = str(obj.pk) if obj is not None and getattr(obj, "pk", None) else ""

    return AuditLog.objects.create(
        actor=user,
        actor_email=getattr(user, "email", "") if user else "",
        business=business,
        action=action,
        object_type=obj_type,
        object_id=obj_id,
        ip_address=get_client_ip(request),
        metadata=metadata or {},
    )
