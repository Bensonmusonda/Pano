import asyncio
import io
import uuid

from PIL import Image, ImageOps, UnidentifiedImageError

from app.errors import AppError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB hard cap
MAX_IMAGE_PIXELS = 36_000_000  # Guard against decompression bombs
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


def _strip_metadata_and_encode(
    raw_bytes: bytes,
    purpose: str,
) -> tuple[bytes, bytes, int, int]:
    """Validate magic bytes via Pillow, orient via EXIF, rebuild clean pixel buffer
    with zero EXIF/GPS/XMP metadata, and encode cover + thumb WebP variants."""
    if not raw_bytes:
        raise AppError("Uploaded file is empty.", status_code=400, code="EMPTY_FILE")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise AppError(
            "Image exceeds the 5 MB upload limit.",
            status_code=413,
            code="PAYLOAD_TOO_LARGE",
        )

    # Quick prefix guard against XML/SVG/HTML disguised as .jpg/.png
    head = raw_bytes[:256].lstrip().lower()
    if head.startswith((b"<!doctype", b"<html", b"<svg", b"<?xml", b"<script")):
        raise AppError(
            "Only JPEG, PNG, and WebP raster images are accepted.",
            status_code=400,
            code="UNSUPPORTED_MEDIA_TYPE",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as src:
            fmt = (src.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise AppError(
                    "Only JPEG, PNG, and WebP images are supported.",
                    status_code=400,
                    code="UNSUPPORTED_MEDIA_TYPE",
                )
            w, h = src.size
            if w <= 0 or h <= 0 or (w * h) > MAX_IMAGE_PIXELS:
                raise AppError(
                    "Image dimensions are invalid or too large.",
                    status_code=400,
                    code="INVALID_IMAGE_DIMENSIONS",
                )

            oriented = ImageOps.exif_transpose(src)
            target_mode = "RGBA" if oriented.mode in ("RGBA", "LA") or (
                oriented.mode == "P" and "transparency" in oriented.info
            ) else "RGB"
            converted = oriented.convert(target_mode)

            # Rebuild from raw uncompressed pixel bytes so zero EXIF/GPS/XMP chunks carry over
            clean = Image.frombytes(target_mode, converted.size, converted.tobytes())
    except AppError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise AppError(
            "Could not decode image file. Please upload a valid JPEG, PNG, or WebP.",
            status_code=400,
            code="INVALID_IMAGE",
        ) from exc

    if purpose == "avatar":
        cover_img = ImageOps.fit(clean, (400, 400), method=Image.Resampling.LANCZOS)
        thumb_img = ImageOps.fit(clean, (160, 160), method=Image.Resampling.LANCZOS)
    else:
        cover_img = clean.copy()
        cover_img.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        thumb_img = clean.copy()
        thumb_img.thumbnail((480, 480), Image.Resampling.LANCZOS)

    cover_buf = io.BytesIO()
    cover_img.save(cover_buf, format="WEBP", quality=78, method=4)
    cover_bytes = cover_buf.getvalue()

    # Adaptive quality step-down if an unusually noisy photo exceeds 180 KB target
    if purpose != "avatar" and len(cover_bytes) > 180 * 1024:
        cover_buf = io.BytesIO()
        cover_img.save(cover_buf, format="WEBP", quality=64, method=4)
        cover_bytes = cover_buf.getvalue()

    thumb_buf = io.BytesIO()
    thumb_img.save(thumb_buf, format="WEBP", quality=72, method=4)
    thumb_bytes = thumb_buf.getvalue()

    return cover_bytes, thumb_bytes, cover_img.width, cover_img.height


async def process_image_upload(
    raw_bytes: bytes,
    purpose: str,
) -> dict[str, object]:
    cover_bytes, thumb_bytes, width, height = await asyncio.to_thread(
        _strip_metadata_and_encode, raw_bytes, purpose
    )
    asset_id = uuid.uuid4().hex
    folder = "avatars" if purpose == "avatar" else "flyers"
    cover_key = f"{folder}/{asset_id}_cover.webp"
    thumb_key = f"{folder}/{asset_id}_thumb.webp"

    return {
        "cover_key": cover_key,
        "thumb_key": thumb_key,
        "cover_bytes": cover_bytes,
        "thumb_bytes": thumb_bytes,
        "width": width,
        "height": height,
        "size_bytes": len(cover_bytes),
    }
