from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.errors import AppError
from app.models import MediaAsset, User
from app.schemas import MediaUploadResultDTO
from app.security import enforce_rate_limit, get_current_user
from app.services.images import MAX_UPLOAD_BYTES, process_image_upload
from app.services.storage import get_storage_backend

router = APIRouter(tags=["Media"])


@router.post(
    "/uploads/media",
    response_model=MediaUploadResultDTO,
    status_code=status.HTTP_201_CREATED,
)
async def upload_media(
    file: UploadFile = File(...),
    purpose: str = Form("flyer"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MediaUploadResultDTO:
    normalized_purpose = purpose.strip().lower()
    if normalized_purpose == "event_cover":
        normalized_purpose = "flyer"
    if normalized_purpose not in ("flyer", "avatar"):
        raise AppError(
            "purpose must be 'flyer' or 'avatar'.",
            status_code=400,
            code="INVALID_PURPOSE",
        )

    await enforce_rate_limit(
        db,
        bucket_key=f"upload:{user.id}",
        max_hits=20,
        window_seconds=3600,
        error_message="Upload limit reached. Please try again later.",
    )

    # Read at most MAX_UPLOAD_BYTES + 1 to detect oversized streams cleanly
    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    processed = await process_image_upload(raw_bytes, normalized_purpose)

    storage = get_storage_backend()
    cover_url = await storage.put_bytes(
        str(processed["cover_key"]),
        processed["cover_bytes"],  # type: ignore[arg-type]
        "image/webp",
    )
    thumb_url = await storage.put_bytes(
        str(processed["thumb_key"]),
        processed["thumb_bytes"],  # type: ignore[arg-type]
        "image/webp",
    )

    asset = MediaAsset(
        owner_id=user.id,
        purpose=normalized_purpose,
        cover_key=str(processed["cover_key"]),
        thumb_key=str(processed["thumb_key"]),
        cover_url=cover_url,
        thumb_url=thumb_url,
        mime_type="image/webp",
        width_px=int(processed["width"]),  # type: ignore[arg-type]
        height_px=int(processed["height"]),  # type: ignore[arg-type]
        size_bytes=int(processed["size_bytes"]),  # type: ignore[arg-type]
    )
    db.add(asset)
    await db.commit()

    return MediaUploadResultDTO(
        url=cover_url,
        thumbUrl=thumb_url,
        sizeBytes=asset.size_bytes,
        width=asset.width_px,
        height=asset.height_px,
        mimeType="image/webp",
    )
