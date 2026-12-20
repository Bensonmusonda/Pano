from datetime import UTC, datetime
import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.errors import AppError
from app.models import AuthSession, Event, EventTag, Niche, Report, Tag, User
from app.routers.events import (
    _fetch_and_serialize_detail,
    _resolve_niche_area_venue,
    resolve_event_thumb_url,
)
from app.routers.safety import serialize_safety_report
from app.schemas import (
    AdminCreateNichePayload,
    AdminCreateTagPayload,
    AdminUpdateNichePayload,
    AdminUpdateTagPayload,
    CreateEventPayload,
    EventDetailDTO,
    NicheConfigDTO,
    ResolveReportPayload,
    SafetyReportDTO,
    TagDTO,
)
from app.security import require_admin
from app.serializers import (
    compute_approx_coords,
    coords_to_wkt,
    serialize_niche,
    serialize_tag,
)

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.post("/niches", response_model=NicheConfigDTO, status_code=status.HTTP_201_CREATED)
async def admin_create_niche(
    payload: AdminCreateNichePayload,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> NicheConfigDTO:
    slug = payload.slug.strip().lower()
    existing = (await db.execute(select(Niche).where(Niche.slug == slug))).scalar_one_or_none()
    if existing is not None:
        raise AppError("A niche with this slug already exists.", status_code=409, code="NICHE_EXISTS")

    if payload.isDefault:
        await db.execute(update(Niche).values(is_default=False))

    niche = Niche(
        slug=slug,
        name=payload.name.strip(),
        city_name=payload.cityName.strip() or "Lusaka",
        default_timezone=payload.defaultTimezone.strip() or "Africa/Lusaka",
        hero_copy=payload.heroCopy.strip(),
        empty_state_copy=payload.emptyStateCopy.strip(),
        default_center=coords_to_wkt(payload.defaultCenter),
        default_zoom=payload.defaultZoom,
        default_filter_config=payload.defaultFilterConfig.model_dump(),
        wishes_enabled=payload.wishesEnabled,
        is_default=payload.isDefault,
        is_enabled=True if payload.isDefault else payload.isEnabled,
    )
    db.add(niche)
    await db.commit()
    await db.refresh(niche)
    return serialize_niche(niche)


@router.patch("/niches/{niche_id}", response_model=NicheConfigDTO)
async def admin_update_niche(
    niche_id: str,
    payload: AdminUpdateNichePayload,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> NicheConfigDTO:
    try:
        nid = uuid.UUID(niche_id)
    except ValueError as exc:
        raise AppError("Niche not found.", status_code=404, code="NOT_FOUND") from exc

    niche = (await db.execute(select(Niche).where(Niche.id == nid))).scalar_one_or_none()
    if niche is None:
        raise AppError("Niche not found.", status_code=404, code="NOT_FOUND")

    fields = payload.model_fields_set
    if payload.isDefault is True:
        await db.execute(update(Niche).where(Niche.id != nid).values(is_default=False))
        niche.is_default = True
        niche.is_enabled = True

    if "slug" in fields and payload.slug is not None:
        niche.slug = payload.slug.strip().lower()
    if "name" in fields and payload.name is not None:
        niche.name = payload.name.strip()
    if "cityName" in fields and payload.cityName is not None:
        niche.city_name = payload.cityName.strip()
    if "defaultTimezone" in fields and payload.defaultTimezone is not None:
        niche.default_timezone = payload.defaultTimezone.strip()
    if "heroCopy" in fields and payload.heroCopy is not None:
        niche.hero_copy = payload.heroCopy.strip()
    if "emptyStateCopy" in fields and payload.emptyStateCopy is not None:
        niche.empty_state_copy = payload.emptyStateCopy.strip()
    if "defaultCenter" in fields and payload.defaultCenter is not None:
        niche.default_center = coords_to_wkt(payload.defaultCenter)
    if "defaultZoom" in fields and payload.defaultZoom is not None:
        niche.default_zoom = payload.defaultZoom
    if "defaultFilterConfig" in fields and payload.defaultFilterConfig is not None:
        niche.default_filter_config = payload.defaultFilterConfig.model_dump()
    if "wishesEnabled" in fields and payload.wishesEnabled is not None:
        niche.wishes_enabled = payload.wishesEnabled
    if "isEnabled" in fields and payload.isEnabled is not None and not payload.isDefault:
        niche.is_enabled = payload.isEnabled
        if not niche.is_enabled and niche.is_default:
            niche.is_default = False
            fallback = (
                await db.execute(
                    select(Niche).where(Niche.id != nid, Niche.is_enabled.is_(True)).limit(1)
                )
            ).scalar_one_or_none()
            if fallback:
                fallback.is_default = True

    niche.updated_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(niche)
    return serialize_niche(niche)


@router.post("/tags", response_model=TagDTO, status_code=status.HTTP_201_CREATED)
async def admin_create_tag(
    payload: AdminCreateTagPayload,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> TagDTO:
    niche = (
        await db.execute(select(Niche).where(Niche.slug == payload.nicheSlug.strip()))
    ).scalar_one_or_none()
    if niche is None:
        raise AppError("Niche not found.", status_code=404, code="NOT_FOUND")

    slug = payload.slug.strip().lower()
    dup = (
        await db.execute(select(Tag).where(Tag.niche_id == niche.id, Tag.slug == slug))
    ).scalar_one_or_none()
    if dup is not None:
        raise AppError("A tag with this slug already exists in this niche.", status_code=409, code="TAG_EXISTS")

    tag = Tag(
        niche_id=niche.id,
        name=payload.name.strip(),
        slug=slug,
        is_active=True,
        approval_status="approved",
    )
    db.add(tag)
    await db.commit()
    await db.refresh(tag)
    return serialize_tag(tag, niche.slug)


@router.patch("/tags/{tag_id}", response_model=TagDTO)
async def admin_update_tag(
    tag_id: str,
    payload: AdminUpdateTagPayload,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> TagDTO:
    try:
        tid = uuid.UUID(tag_id)
    except ValueError as exc:
        raise AppError("Tag not found.", status_code=404, code="NOT_FOUND") from exc

    row = (
        await db.execute(
            select(Tag, Niche.slug).join(Niche, Niche.id == Tag.niche_id).where(Tag.id == tid)
        )
    ).first()
    if row is None:
        raise AppError("Tag not found.", status_code=404, code="NOT_FOUND")
    tag, niche_slug = row

    fields = payload.model_fields_set
    if "name" in fields and payload.name is not None:
        tag.name = payload.name.strip()
    if "slug" in fields and payload.slug is not None:
        tag.slug = payload.slug.strip().lower()
    if "isActive" in fields and payload.isActive is not None:
        tag.is_active = payload.isActive
    tag.updated_at = datetime.now(UTC)

    await db.commit()
    await db.refresh(tag)
    return serialize_tag(tag, niche_slug)


@router.get("/reports", response_model=list[SafetyReportDTO])
async def admin_list_reports(
    status: str | None = Query(default=None),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[SafetyReportDTO]:
    stmt = select(Report)
    if status in ("open", "resolved", "dismissed"):
        stmt = stmt.where(Report.status == status)
    stmt = stmt.order_by(Report.created_at.desc())
    rows = (await db.execute(stmt)).scalars().all()
    return [await serialize_safety_report(db, r) for r in rows]


@router.post("/reports/{report_id}/resolve", response_model=SafetyReportDTO)
async def admin_resolve_report(
    report_id: str,
    payload: ResolveReportPayload,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> SafetyReportDTO:
    try:
        rid = uuid.UUID(report_id)
    except ValueError as exc:
        raise AppError("Report not found.", status_code=404, code="NOT_FOUND") from exc

    report = (await db.execute(select(Report).where(Report.id == rid))).scalar_one_or_none()
    if report is None:
        raise AppError("Report not found.", status_code=404, code="NOT_FOUND")

    now = datetime.now(UTC)
    report.status = "dismissed" if payload.action == "dismiss" else "resolved"
    report.resolution_action = payload.action
    report.resolution_note = payload.note.strip() if payload.note else None
    report.resolved_by = admin.id
    report.resolved_at = now

    if report.target_type == "event":
        evt = (await db.execute(select(Event).where(Event.id == report.target_id))).scalar_one_or_none()
        if evt is not None:
            if payload.action == "remove":
                evt.status = "removed"
                evt.updated_at = now
            elif payload.action == "restore":
                evt.status = "published"
                evt.updated_at = now
    elif report.target_type == "user" and payload.action == "suspend":
        usr = (await db.execute(select(User).where(User.id == report.target_id))).scalar_one_or_none()
        if usr is not None and usr.role != "admin":
            usr.status = "suspended"
            usr.updated_at = now
            await db.execute(
                update(AuthSession)
                .where(AuthSession.user_id == usr.id, AuthSession.revoked_at.is_(None))
                .values(revoked_at=now)
            )

    dto = await serialize_safety_report(db, report)
    await db.commit()
    return dto


@router.post("/events", response_model=EventDetailDTO, status_code=status.HTTP_201_CREATED)
async def admin_seed_event(
    payload: CreateEventPayload,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> EventDetailDTO:
    starts_at = payload.startsAt if payload.startsAt.tzinfo else payload.startsAt.replace(tzinfo=UTC)
    ends_at = payload.endsAt if payload.endsAt.tzinfo else payload.endsAt.replace(tzinfo=UTC)
    if ends_at <= starts_at:
        raise AppError("End time must be after start time.", status_code=400, code="INVALID_TIME_RANGE")

    niche, venue, area = await _resolve_niche_area_venue(
        db,
        niche_slug=payload.nicheSlug,
        venue_id_str=payload.venueId,
        area_name=payload.areaName,
        coords=payload.location,
    )

    resolved_thumb_url = await resolve_event_thumb_url(db, payload.flyerUrl, payload.thumbUrl)
    approx = compute_approx_coords(payload.location, f"seed:{payload.title}")
    event = Event(
        organizer_id=admin.id,
        niche_id=niche.id,
        venue_id=venue.id if venue else None,
        area_id=area.id if area else None,
        title=payload.title.strip(),
        description=payload.description.strip(),
        starts_at=starts_at,
        ends_at=ends_at,
        location=coords_to_wkt(payload.location),
        approx_location=coords_to_wkt(approx),
        custom_venue_name=payload.venueName.strip(),
        area_name_override=(payload.areaName or (area.name if area else "Lusaka")).strip(),
        landmark_hint=payload.landmarkHint.strip(),
        cover_url=payload.flyerUrl,
        thumb_url=resolved_thumb_url,
        poster_tone=payload.posterTone or "eucalyptus",
        status="published",
        source="admin_seeded",
        seeded_source_note=(payload.seededSourceNote or "").strip() or None,
    )
    db.add(event)
    await db.flush()

    if payload.tagSlugs:
        valid_tags = (
            await db.execute(
                select(Tag).where(Tag.niche_id == niche.id, Tag.slug.in_(payload.tagSlugs))
            )
        ).scalars().all()
        for t in valid_tags:
            db.add(EventTag(event_id=event.id, tag_id=t.id))

    await db.commit()
    return await _fetch_and_serialize_detail(db, event.id, admin)
