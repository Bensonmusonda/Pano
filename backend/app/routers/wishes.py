from datetime import UTC, datetime, timedelta
import uuid

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.errors import AppError
from app.models import Area, Event, Niche, Tag, User, Wish, WishSupport, WishTag
from app.schemas import CreateWishPayload, EventWishDTO, TagDTO, UserSummaryDTO
from app.security import (
    enforce_rate_limit,
    get_blocked_user_ids,
    get_optional_user,
    hash_client_ip,
    hash_guest_actor_id,
)
from app.serializers import make_initials, serialize_tag, serialize_user_summary, to_iso_utc

router = APIRouter(prefix="/wishes", tags=["Wishes"])


def _resolve_explicit_actor_key(viewer: User | None, x_pano_guest_id: str | None) -> str | None:
    if viewer is not None:
        return str(viewer.id)
    if x_pano_guest_id and len(x_pano_guest_id.strip()) >= 4:
        return hash_guest_actor_id(x_pano_guest_id)
    return None


def _resolve_actor_key(viewer: User | None, x_pano_guest_id: str | None, ip_hash: str) -> str:
    explicit = _resolve_explicit_actor_key(viewer, x_pano_guest_id)
    if explicit is not None:
        return explicit
    return f"g_ip_{ip_hash[:16]}"


async def _serialize_wishes(
    db: AsyncSession,
    wishes: list[Wish],
    viewer: User | None = None,
    viewer_actor_key: str | None = None,
) -> list[EventWishDTO]:
    if not wishes:
        return []

    wish_ids = [w.id for w in wishes]
    niche_ids = {w.niche_id for w in wishes}
    area_ids = {w.area_id for w in wishes if w.area_id}
    creator_ids = {w.creator_id for w in wishes if w.creator_id}
    event_ids = {w.fulfilled_by_event_id for w in wishes if w.fulfilled_by_event_id}

    niches = {
        n.id: n
        for n in (await db.execute(select(Niche).where(Niche.id.in_(niche_ids)))).scalars().all()
    }
    areas = (
        {
            a.id: a
            for a in (await db.execute(select(Area).where(Area.id.in_(area_ids)))).scalars().all()
        }
        if area_ids
        else {}
    )
    creators = (
        {
            u.id: u
            for u in (await db.execute(select(User).where(User.id.in_(creator_ids)))).scalars().all()
        }
        if creator_ids
        else {}
    )
    fulfilled_events = (
        {
            eid: title
            for eid, title in (
                await db.execute(select(Event.id, Event.title).where(Event.id.in_(event_ids)))
            ).all()
        }
        if event_ids
        else {}
    )

    tag_rows = (
        await db.execute(
            select(WishTag.wish_id, Tag)
            .join(Tag, Tag.id == WishTag.tag_id)
            .where(WishTag.wish_id.in_(wish_ids))
            .order_by(Tag.display_order.asc(), Tag.name.asc())
        )
    ).all()
    tags_by_wish: dict[uuid.UUID, list[TagDTO]] = {wid: [] for wid in wish_ids}
    for wid, tag in tag_rows:
        w_niche = niches.get(next(w.niche_id for w in wishes if w.id == wid))
        tags_by_wish[wid].append(serialize_tag(tag, w_niche.slug if w_niche else "lusaka-makers-tech"))

    sup_rows = (
        await db.execute(
            select(WishSupport.wish_id, WishSupport.actor_key)
            .where(WishSupport.wish_id.in_(wish_ids))
            .order_by(WishSupport.created_at.asc())
        )
    ).all()
    supporters_by_wish: dict[uuid.UUID, list[str]] = {wid: [] for wid in wish_ids}
    for wid, actor in sup_rows:
        supporters_by_wish[wid].append(actor)

    dtos: list[EventWishDTO] = []
    for w in wishes:
        niche = niches.get(w.niche_id)
        area = areas.get(w.area_id) if w.area_id else None
        creator = creators.get(w.creator_id) if w.creator_id else None
        if creator is not None:
            author_dto = serialize_user_summary(creator)
        else:
            g_name = w.guest_name or "Lusaka neighbor"
            author_dto = UserSummaryDTO(
                id="guest",
                displayName=g_name,
                initials=make_initials(g_name),
                avatarUrl=None,
                bio="",
                role="member",
            )

        sup_list = supporters_by_wish.get(w.id, [])
        public_supporters = [actor for actor in sup_list if not actor.startswith(("g_", "guest-"))]
        is_backed = bool(viewer_actor_key and viewer_actor_key in sup_list)
        is_posted = bool(
            (viewer is not None and w.creator_id == viewer.id)
            or (viewer_actor_key is not None and w.guest_actor_id == viewer_actor_key)
        )
        can_delete = bool(is_posted or (viewer is not None and viewer.role == "admin"))
        status_val = "fulfilled" if w.status == "fulfilled" else "open"
        f_title = fulfilled_events.get(w.fulfilled_by_event_id) if w.fulfilled_by_event_id else None

        dtos.append(
            EventWishDTO(
                id=str(w.id),
                nicheSlug=niche.slug if niche else "lusaka-makers-tech",
                title=w.title,
                details=w.details or "",
                areaSlug=area.slug if area else "cbd",
                areaName=area.name if area else "Lusaka",
                preferredTiming=w.preferred_timing or "Flexible",
                tags=tags_by_wish.get(w.id, []),
                author=author_dto,
                supporterIds=public_supporters,
                supportCount=len(sup_list),
                isBackedByMe=is_backed,
                isPostedByMe=is_posted,
                canDelete=can_delete,
                status=status_val,  # type: ignore[arg-type]
                fulfilledEventId=str(w.fulfilled_by_event_id) if w.fulfilled_by_event_id else None,
                fulfilledEventTitle=f_title,
                createdAt=to_iso_utc(w.created_at),
            )
        )
    return dtos


@router.get("", response_model=list[EventWishDTO])
async def list_wishes(
    niche: str | None = Query(default=None),
    areaSlug: str | None = Query(default=None),
    x_pano_guest_id: str | None = Header(default=None),
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> list[EventWishDTO]:
    now = datetime.now(UTC)
    conditions = [
        Wish.status.in_(("open", "fulfilled")),
        Wish.expires_at > now,
    ]

    blocked_ids = await get_blocked_user_ids(db, viewer)
    if blocked_ids:
        conditions.append(
            (Wish.creator_id.is_(None)) | (Wish.creator_id.notin_(blocked_ids))
        )

    if niche:
        niche_id = (await db.execute(select(Niche.id).where(Niche.slug == niche))).scalar_one_or_none()
        if niche_id is None:
            return []
        conditions.append(Wish.niche_id == niche_id)

    if areaSlug:
        area_id = (await db.execute(select(Area.id).where(Area.slug == areaSlug))).scalar_one_or_none()
        if area_id is None:
            return []
        conditions.append(Wish.area_id == area_id)

    rows = (
        await db.execute(
            select(Wish)
            .where(*conditions)
            .order_by(Wish.supporter_count.desc(), Wish.created_at.desc())
            .limit(100)
        )
    ).scalars().all()

    viewer_actor_key = _resolve_explicit_actor_key(viewer, x_pano_guest_id)
    return await _serialize_wishes(db, list(rows), viewer=viewer, viewer_actor_key=viewer_actor_key)


@router.post("", response_model=EventWishDTO, status_code=status.HTTP_201_CREATED)
async def create_wish(
    payload: CreateWishPayload,
    request: Request,
    x_pano_guest_id: str | None = Header(default=None),
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> EventWishDTO:
    ip_hash = hash_client_ip(request)
    actor_key = _resolve_actor_key(viewer, x_pano_guest_id, ip_hash)

    await enforce_rate_limit(
        db,
        bucket_key=f"create_wish:{actor_key}",
        max_hits=10,
        window_seconds=3600,
    )

    if payload.nicheSlug:
        niche = (await db.execute(select(Niche).where(Niche.slug == payload.nicheSlug))).scalar_one_or_none()
    else:
        niche = (await db.execute(select(Niche).where(Niche.is_default.is_(True)))).scalar_one_or_none()
    if niche is None:
        niche = (await db.execute(select(Niche).order_by(Niche.created_at.asc()))).scalars().first()
    if niche is None:
        raise AppError("No active niche configured.", status_code=400, code="NO_NICHE")

    area = (await db.execute(select(Area).where(Area.slug == payload.areaSlug))).scalar_one_or_none()
    if area is None:
        area = (await db.execute(select(Area).order_by(Area.name.asc()))).scalars().first()
    if area is None:
        raise AppError("Choose a Lusaka neighborhood for this wish.", status_code=400, code="INVALID_AREA")

    now = datetime.now(UTC)
    wish = Wish(
        creator_id=viewer.id if viewer else None,
        guest_actor_id=None if viewer else actor_key,
        guest_name=None if viewer else ((payload.guestName or "").strip() or "Lusaka neighbor"),
        niche_id=niche.id,
        area_id=area.id,
        title=payload.title.strip(),
        details=(payload.details or "").strip(),
        preferred_timing=payload.preferredTiming.strip() or "Flexible",
        approx_location=area.center,  # Snapped to 3-decimal ~110m grid by trg_wishes_snap_location
        supporter_count=1,
        status="open",
        expires_at=now + timedelta(days=niche.wish_ttl_days),
    )
    db.add(wish)
    await db.flush()

    db.add(
        WishSupport(
            wish_id=wish.id,
            actor_key=actor_key,
            user_id=viewer.id if viewer else None,
        )
    )

    if payload.tagSlugs:
        valid_tags = (
            await db.execute(
                select(Tag).where(Tag.niche_id == niche.id, Tag.slug.in_(payload.tagSlugs[:3]))
            )
        ).scalars().all()
        for t in valid_tags:
            db.add(WishTag(wish_id=wish.id, tag_id=t.id))

    await db.commit()
    await db.refresh(wish)
    return (await _serialize_wishes(db, [wish], viewer=viewer, viewer_actor_key=actor_key))[0]


@router.post("/{wish_id}/support", response_model=EventWishDTO)
async def toggle_wish_support(
    wish_id: str,
    request: Request,
    x_pano_guest_id: str | None = Header(default=None),
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> EventWishDTO:
    try:
        wid = uuid.UUID(wish_id)
    except ValueError as exc:
        raise AppError("Wish not found.", status_code=404, code="NOT_FOUND") from exc

    wish = (await db.execute(select(Wish).where(Wish.id == wid))).scalar_one_or_none()
    if wish is None:
        raise AppError("Wish not found.", status_code=404, code="NOT_FOUND")

    ip_hash = hash_client_ip(request)
    actor_key = _resolve_actor_key(viewer, x_pano_guest_id, ip_hash)

    existing = (
        await db.execute(
            select(WishSupport).where(
                WishSupport.wish_id == wid,
                WishSupport.actor_key == actor_key,
            )
        )
    ).scalar_one_or_none()

    now = datetime.now(UTC)
    if existing is not None:
        await db.delete(existing)
        wish.supporter_count = max(0, (wish.supporter_count or 1) - 1)
    else:
        db.add(
            WishSupport(
                wish_id=wid,
                actor_key=actor_key,
                user_id=viewer.id if viewer else None,
            )
        )
        wish.supporter_count = (wish.supporter_count or 0) + 1
        # Rolling 30-day extension capped at 90 days from wish creation (system-design.md §3.7)
        max_expiry = wish.created_at + timedelta(days=90)
        rolling_expiry = now + timedelta(days=30)
        wish.expires_at = min(max_expiry, max(wish.expires_at, rolling_expiry))

    wish.updated_at = now
    await db.commit()
    await db.refresh(wish)
    return (await _serialize_wishes(db, [wish], viewer=viewer, viewer_actor_key=actor_key))[0]


@router.delete("/{wish_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_wish(
    wish_id: str,
    x_pano_guest_id: str | None = Header(default=None),
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    try:
        wid = uuid.UUID(wish_id)
    except ValueError as exc:
        raise AppError("Wish not found.", status_code=404, code="NOT_FOUND") from exc

    wish = (await db.execute(select(Wish).where(Wish.id == wid))).scalar_one_or_none()
    if wish is None:
        raise AppError("Wish not found.", status_code=404, code="NOT_FOUND")

    explicit_actor_key = _resolve_explicit_actor_key(viewer, x_pano_guest_id)
    is_admin = bool(viewer and viewer.role == "admin")
    is_owner = (
        (viewer is not None and wish.creator_id == viewer.id)
        or (
            explicit_actor_key is not None
            and wish.guest_actor_id is not None
            and wish.guest_actor_id == explicit_actor_key
        )
    )
    if not (is_owner or is_admin):
        raise AppError(
            "Only the person who posted this wish can remove it.",
            status_code=403,
            code="FORBIDDEN",
        )

    await db.execute(delete(Wish).where(Wish.id == wid))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
