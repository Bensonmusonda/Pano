from datetime import UTC, datetime
import uuid

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.errors import AppError
from app.models import AuthSession, Event, SavedEvent, User
from app.schemas import (
    DeleteAccountPayload,
    UpdateCurrentUserPayload,
    UpdatePasswordPayload,
    UserProfileDTO,
    UserSummaryDTO,
    validate_password_not_containing_email,
)
from app.security import (
    clear_session_cookie,
    enforce_rate_limit,
    extract_session_token,
    get_blocked_user_ids,
    get_current_user,
    get_optional_user,
    hash_password,
    hash_token,
    verify_password,
)
from app.serializers import serialize_user_profile, serialize_user_summary

router = APIRouter(tags=["Users"])


@router.get("/me", response_model=UserProfileDTO | None)
async def get_me(
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileDTO | None:
    if user is None:
        return None
    return await serialize_user_profile(db, user)


@router.patch("/me", response_model=UserProfileDTO)
async def update_me(
    payload: UpdateCurrentUserPayload,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileDTO:
    fields_set = payload.model_fields_set

    if "displayName" in fields_set and payload.displayName is not None:
        user.display_name = payload.displayName.strip()
    if "bio" in fields_set:
        user.bio = (payload.bio or "").strip()
    if "avatarUrl" in fields_set:
        user.avatar_url = payload.avatarUrl
    if "themePreference" in fields_set and payload.themePreference is not None:
        user.theme_preference = payload.themePreference

    if "savedEventIds" in fields_set and payload.savedEventIds is not None:
        parsed_uuids: list[uuid.UUID] = []
        seen: set[uuid.UUID] = set()
        for raw_id in payload.savedEventIds:
            try:
                uid = uuid.UUID(str(raw_id))
                if uid not in seen:
                    seen.add(uid)
                    parsed_uuids.append(uid)
            except ValueError:
                continue

        await db.execute(delete(SavedEvent).where(SavedEvent.user_id == user.id))
        if parsed_uuids:
            valid_ids = set(
                (
                    await db.execute(
                        select(Event.id).where(
                            Event.id.in_(parsed_uuids),
                            Event.status.notin_(("deleted", "removed")),
                        )
                    )
                ).scalars().all()
            )
            now = datetime.now(UTC)
            for idx, eid in enumerate(parsed_uuids):
                if eid in valid_ids:
                    db.add(
                        SavedEvent(
                            user_id=user.id,
                            event_id=eid,
                            created_at=now,
                        )
                    )

    user.updated_at = datetime.now(UTC)
    await db.flush()
    profile = await serialize_user_profile(db, user)
    await db.commit()
    return profile


@router.post("/me/password", response_model=UserProfileDTO)
async def update_my_password(
    payload: UpdatePasswordPayload,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileDTO:
    await enforce_rate_limit(
        db,
        bucket_key=f"pw_change:{user.id}",
        max_hits=10,
        window_seconds=3600,
        error_message="Too many password changes. Please try again later.",
    )

    try:
        validate_password_not_containing_email(payload.newPassword, user.email)
    except ValueError as exc:
        raise AppError(str(exc), status_code=400, code="WEAK_PASSWORD") from exc

    if user.password_hash:
        if not payload.currentPassword or not verify_password(
            payload.currentPassword, user.password_hash
        ):
            raise AppError(
                "Current password is incorrect.",
                status_code=400,
                code="INVALID_CURRENT_PASSWORD",
            )

    now = datetime.now(UTC)
    user.password_hash = hash_password(payload.newPassword)
    user.updated_at = now

    # Keep the current session active while signing out other devices
    raw_token = extract_session_token(request)
    revoke_stmt = update(AuthSession).where(
        AuthSession.user_id == user.id,
        AuthSession.revoked_at.is_(None),
    )
    if raw_token:
        revoke_stmt = revoke_stmt.where(AuthSession.token_hash != hash_token(raw_token))
    await db.execute(revoke_stmt.values(revoked_at=now))

    await db.flush()
    profile = await serialize_user_profile(db, user)
    await db.commit()
    return profile


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(
    payload: DeleteAccountPayload,
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    if payload.confirmText != "DELETE":
        raise AppError(
            "Type DELETE to confirm account removal.",
            status_code=400,
            code="CONFIRM_REQUIRED",
        )

    now = datetime.now(UTC)
    user.status = "deleted"
    user.deleted_at = now
    user.updated_at = now
    user.display_name = "Former Member"
    user.email = None
    user.phone_e164 = None
    user.password_hash = None
    user.bio = ""
    user.avatar_url = None

    await db.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    await db.execute(delete(SavedEvent).where(SavedEvent.user_id == user.id))
    await db.execute(
        update(Event)
        .where(
            Event.organizer_id == user.id,
            Event.status == "published",
            Event.ends_at > now,
        )
        .values(
            status="cancelled",
            cancel_reason="Organizer closed their account.",
            updated_at=now,
        )
    )
    await db.commit()

    clear_session_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/users/{user_id}", response_model=UserSummaryDTO)
async def get_public_user_profile(
    user_id: str,
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> UserSummaryDTO:
    try:
        uid = uuid.UUID(user_id)
    except ValueError as exc:
        raise AppError("Organizer not found.", status_code=404, code="NOT_FOUND") from exc

    blocked = await get_blocked_user_ids(db, viewer)
    if uid in blocked:
        raise AppError("Organizer not found.", status_code=404, code="NOT_FOUND")

    user = (
        await db.execute(select(User).where(User.id == uid, User.status != "deleted"))
    ).scalar_one_or_none()
    if user is None:
        raise AppError("Organizer not found.", status_code=404, code="NOT_FOUND")

    return serialize_user_summary(user)
