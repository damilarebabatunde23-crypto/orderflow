from rest_framework import status
from rest_framework.views import exception_handler


def orderflow_exception_handler(exc, context):
    """
    Standardizes API error responses with a consistent `error` envelope:
    {
      "error": {
        "code": "...",
        "message": "...",
        "fields": {...}
      },
      "detail": "..."
    }
    Keeping `detail` and field keys alongside `error` preserves compatibility
    with existing DRF clients while giving TypeScript clients a strict envelope.
    """
    response = exception_handler(exc, context)
    if response is None:
        return None

    raw = response.data
    default_code = getattr(exc, "default_code", "error")
    fields = {}
    message = "Request could not be completed."

    if isinstance(raw, dict):
        if "detail" in raw:
            detail_val = raw["detail"]
            message = str(detail_val)
            code = getattr(detail_val, "code", default_code)
        else:
            code = "validation_error"
            for k, v in raw.items():
                if k == "error":
                    continue
                if isinstance(v, list):
                    fields[k] = [str(item) for item in v]
                else:
                    fields[k] = [str(v)]
            first_field = next(iter(fields.values()), None)
            if first_field:
                message = first_field[0]
        payload = dict(raw)
    elif isinstance(raw, list):
        code = default_code
        message = str(raw[0]) if raw else message
        payload = {"detail": message}
    else:
        code = default_code
        message = str(raw)
        payload = {"detail": message}

    payload.setdefault("detail", message)
    payload["error"] = {
        "code": str(code),
        "message": message,
        "status": response.status_code,
        "fields": fields,
    }
    response.data = payload
    return response
