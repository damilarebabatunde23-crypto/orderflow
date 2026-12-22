from PIL import Image
from rest_framework.exceptions import ValidationError

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def validate_uploaded_image(uploaded_file):
    if uploaded_file.size > MAX_IMAGE_BYTES:
        raise ValidationError("Image size must not exceed 5 MB.")
    try:
        img = Image.open(uploaded_file)
        img.verify()
        fmt = (img.format or "").upper()
    except Exception as exc:
        raise ValidationError("Uploaded file is not a valid image.") from exc
    finally:
        uploaded_file.seek(0)

    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise ValidationError(
            f"Unsupported image format '{fmt}'. Allowed: JPEG, PNG, WEBP."
        )
    return uploaded_file
