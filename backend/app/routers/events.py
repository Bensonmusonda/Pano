from datetime import UTC, datetime, time, timedelta
import uuid
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query, Response, status
from geoalchemy2 import Geography
from sqlalchemy import cast, delete, exists, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.errors import AppError
from app.models import (
    Area,
    Event,
    EventTag,
    MediaAsset,
    Niche,
    SearchLog,
    Tag,
    User,
    Venue,
    Wish,
)
from app.schemas import (
    CancelEventPayload,
    Coordinates,
    CreateEventPayload,
    EventDetailDTO,
    EventSummaryDTO,
    PaginatedEventsDTO,
    TagDTO,
    UpdateEventPayload,
)
from app.security import (
    enforce_rate_limit,
    get_blocked_user_ids,
    get_current_user,
    get_optional_user,
)
from app.serializers import (
    compute_approx_coords,
    coords_to_geog_expr,
    coords_to_wkt,
    serialize_event_detail,
    serialize_event_summary,
    serialize_tag,
)

router = APIRouter(tags=["Events"])

LUSAKA_TZ = ZoneInfo("Africa/Lusaka")


def _parse_bbox(raw_bbox: str) -> tuple[float, float, float, float]:
    parts = [p.strip() for p in raw_bbox.split(",")]
    if len(parts) != 4:
        raise AppError(
            "bbox must have 4 comma-separated numbers: west,south,east,north.",
            status_code=400,
            code="INVALID_BBOX",
        )
    try:
        west, south, east, north = (float(p) for p in parts)
    except ValueError as exc:
        raise AppError("bbox coordinates must be valid numbers.", status_code=400, code="INVALID_BBOX") from exc
    if not (-180 <= west <= 180 and -180 <= east <= 180 and -90 <= south <= 90 and -90 <= north <= 90):
        raise AppError("bbox coordinates out of range.", status_code=400, code="INVALID_BBOX")
    if west > east or south > north:
        raise AppError("bbox west must be <= east and south <= north.", status_code=400, code="INVALID_BBOX")
    return west, south, east, north


def _compute_date_window(
    date_preset: str | None,
    starts_after: datetime | None,
    ends_before: datetime | None,
) -> tuple[datetime | None, datetime | None]:
    now_cat = datetime.now(LUSAKA_TZ)
    today_date = now_cat.date()

    if date_preset == "today":
        win_start = datetime.combine(today_date, time(0, 0, 0), tzinfo=LUSAKA_TZ).astimezone(UTC)
        win_end = datetime.combine(today_date, time(23, 59, 59), tzinfo=LUSAKA_TZ).astimezone(UTC)
        return win_start, win_end

    if date_preset == "this_weekend":
        # Friday 17:00 CAT through Sunday 23:59:59 CAT of current/upcoming weekend
        weekday = today_date.weekday()  # Mon=0 .. Fri=4, Sat=5, Sun=6
        if weekday <= 4:
            friday = today_date + timedelta(days=(4 - weekday))
        elif weekday == 5:
            friday = today_date - timedelta(days=1)
        else:
            friday = today_date - timedelta(days=2)
        sunday = friday + timedelta(days=2)
        win_start = datetime.combine(friday, time(17, 0, 0), tzinfo=LUSAKA_TZ).astimezone(UTC)
        win_end = datetime.combine(sunday, time(23, 59, 59), tzinfo=LUSAKA_TZ).astimezone(UTC)
        return win_start, win_end

    if starts_after or ends_before:
        sa_utc = (
            starts_after.replace(tzinfo=UTC)
            if starts_after and starts_after.tzinfo is None
            else (starts_after.astimezone(UTC) if starts_after else None)
        )
        eb_utc = (
            ends_before.replace(tzinfo=UTC)
            if ends_before and ends_before.tzinfo is None
            else (ends_before.astimezone(UTC) if ends_before else None)
        )
        return sa_utc, eb_utc

    return None, None


async def _load_tags_map(
    db: AsyncSession,
    event_ids: list[uuid.UUID],
    niche_slug_by_id: dict[uuid.UUID, str],
    event_niche_by_id: dict[uuid.UUID, uuid.UUID],
) -> dict[uuid.UUID, list[TagDTO]]:
    if not event_ids:
        return {}
    rows = (
        await db.execute(
            select(EventTag.event_id, Tag)
            .join(Tag, Tag.id == EventTag.tag_id)
            .where(EventTag.event_id.in_(event_ids))
            .order_by(Tag.display_order.asc(), Tag.name.asc())
        )
    ).all()
    grouped: dict[uuid.UUID, list[TagDTO]] = {eid: [] for eid in event_ids}
    for eid, tag in rows:
        n_slug = niche_slug_by_id.get(event_niche_by_id[eid], "lusaka-makers-tech")
        grouped[eid].append(serialize_tag(tag, n_slug))
    return grouped


async def _resolve_niche_area_venue(
    db: AsyncSession,
    niche_slug: str | None,
    venue_id_str: str | None,
    area_name: str | None,
    coords: Coordinates,
) -> tuple[Niche, Venue | None, Area | None]:
    if niche_slug:
        niche = (await db.execute(select(Niche).where(Niche.slug == niche_slug))).scalar_one_or_none()
    else:
        niche = (
            await db.execute(
                select(Niche).where(Niche.is_default.is_(True), Niche.is_enabled.is_(True))
            )
        ).scalar_one_or_none()
    if niche is None:
        niche = (await db.execute(select(Niche).order_by(Niche.created_at.asc()))).scalars().first()
    if niche is None:
        raise AppError("No active niche configured.", status_code=400, code="NO_NICHE")

    venue: Venue | None = None
    if venue_id_str:
        try:
            vid = uuid.UUID(venue_id_str)
            venue = (await db.execute(select(Venue).where(Venue.id == vid))).scalar_one_or_none()
        except ValueError:
            venue = None

    area: Area | None = None
    if venue and venue.area_id:
        area = (await db.execute(select(Area).where(Area.id == venue.area_id))).scalar_one_or_none()
    if area is None and area_name and area_name.strip():
        clean_area = area_name.strip()
        area = (
            await db.execute(
                select(Area).where(
                    or_(Area.name.ilike(clean_area), Area.slug.ilike(clean_area))
                )
            )
        ).scalars().first()
    if area is None:
        pt = coords_to_geog_expr(coords)
        area = (
            await db.execute(
                select(Area)
                .where(Area.is_active.is_(True))
                .order_by(func.ST_Distance(Area.center, pt).asc())
                .limit(1)
            )
        ).scalar_one_or_none()

    return niche, venue, area


async def resolve_event_thumb_url(
    db: AsyncSession,
    flyer_url: str | None,
    explicit_thumb_url: str | None = None,
) -> str | None:
    if explicit_thumb_url:
        return explicit_thumb_url
    if not flyer_url:
        return None
    matched = (
        await db.execute(
            select(MediaAsset.thumb_url)
            .where(MediaAsset.cover_url == flyer_url)
            .order_by(MediaAsset.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    return matched or flyer_url


async def _fetch_and_serialize_detail(
    db: AsyncSession,
    event_id: uuid.UUID,
    viewer: User | None,
) -> EventDetailDTO:
    row = (
        await db.execute(
            select(Event, Niche, User, Venue, Area)
            .join(Niche, Niche.id == Event.niche_id)
            .join(User, User.id == Event.organizer_id)
            .outerjoin(Venue, Venue.id == Event.venue_id)
            .outerjoin(Area, Area.id == Event.area_id)
            .where(Event.id == event_id)
        )
    ).first()
    if row is None:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND")
    event, niche, organizer, venue, area = row

    tags_map = await _load_tags_map(
        db,
        [event.id],
        {niche.id: niche.slug},
        {event.id: niche.id},
    )
    return serialize_event_detail(
        event=event,
        niche=niche,
        organizer=organizer,
        tags=tags_map.get(event.id, []),
        venue=venue,
        area=area,
        viewer=viewer,
    )


@router.get("/events", response_model=PaginatedEventsDTO)
async def list_events(
    bbox: str | None = Query(default=None),
    lat: float | None = Query(default=None, ge=-90.0, le=90.0),
    lng: float | None = Query(default=None, ge=-180.0, le=180.0),
    radiusKm: float | None = Query(default=None, ge=0.2, le=200.0),
    niche: str | None = Query(default=None),
    tagSlugs: str | None = Query(default=None),
    datePreset: str | None = Query(default=None),
    startsAfter: datetime | None = Query(default=None),
    endsBefore: datetime | None = Query(default=None),
    q: str | None = Query(default=None),
    includePast: bool = Query(default=False),
    organizerId: str | None = Query(default=None),
    cursor: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedEventsDTO:
    now_utc = datetime.now(UTC)
    conditions = []

    if organizerId:
        try:
            org_uid = uuid.UUID(organizerId)
            conditions.append(Event.organizer_id == org_uid)
            if viewer and (viewer.id == org_uid or viewer.role == "admin"):
                conditions.append(Event.status.in_(("published", "cancelled")))
            else:
                conditions.append(Event.status == "published")
        except ValueError:
            return PaginatedEventsDTO(items=[], totalCount=0, nextCursor=None)
    else:
        conditions.append(Event.status == "published")

    blocked_ids = await get_blocked_user_ids(db, viewer)
    if blocked_ids:
        conditions.append(Event.organizer_id.notin_(blocked_ids))

    if niche:
        niche_row = (await db.execute(select(Niche.id).where(Niche.slug == niche))).scalar_one_or_none()
        if niche_row is None:
            return PaginatedEventsDTO(items=[], totalCount=0, nextCursor=None)
        conditions.append(Event.niche_id == niche_row)

    if not includePast:
        conditions.append(Event.ends_at >= now_utc)

    win_start, win_end = _compute_date_window(datePreset, startsAfter, endsBefore)
    if win_start is not None:
        conditions.append(Event.ends_at >= win_start)
    if win_end is not None:
        conditions.append(Event.starts_at <= win_end)

    if bbox:
        west, south, east, north = _parse_bbox(bbox)
        envelope_geog = cast(func.ST_MakeEnvelope(west, south, east, north, 4326), Geography)
        conditions.append(func.ST_Intersects(Event.location, envelope_geog))

    origin_geog = None
    if lat is not None and lng is not None:
        origin_geog = coords_to_geog_expr(Coordinates(lat=lat, lng=lng))
        if radiusKm is not None:
            conditions.append(func.ST_DWithin(Event.location, origin_geog, radiusKm * 1000.0))

    if tagSlugs:
        slug_list = [s.strip() for s in tagSlugs.split(",") if s.strip()]
        if slug_list:
            tag_subq = (
                select(1)
                .select_from(EventTag)
                .join(Tag, Tag.id == EventTag.tag_id)
                .where(EventTag.event_id == Event.id, Tag.slug.in_(slug_list))
            )
            conditions.append(exists(tag_subq))

    clean_q = (q or "").strip()
    rank_expr = None
    if clean_q:
        like_pat = f"%{clean_q}%"
        ts_query = func.plainto_tsquery("simple", clean_q)
        title_sim = func.similarity(Event.title, clean_q)
        hint_sim = func.similarity(Event.landmark_hint, clean_q)
        venue_subq = (
            select(1)
            .select_from(Venue)
            .where(
                Venue.id == Event.venue_id,
                or_(Venue.name.ilike(like_pat), func.similarity(Venue.name, clean_q) > 0.22),
            )
            .correlate(Event)
        )
        area_subq = (
            select(1)
            .select_from(Area)
            .where(
                Area.id == Event.area_id,
                or_(Area.name.ilike(like_pat), Area.subtitle.ilike(like_pat)),
            )
            .correlate(Event)
        )
        conditions.append(
            or_(
                Event.search_vector.op("@@")(ts_query),
                title_sim > 0.22,
                hint_sim > 0.22,
                Event.title.ilike(like_pat),
                Event.landmark_hint.ilike(like_pat),
                Event.custom_venue_name.ilike(like_pat),
                Event.area_name_override.ilike(like_pat),
                exists(venue_subq),
                exists(area_subq),
            )
        )
        rank_expr = func.coalesce(func.ts_rank(Event.search_vector, ts_query), 0.0) + title_sim + hint_sim

    count_stmt = select(func.count()).select_from(Event).where(*conditions)
    total_count = int((await db.execute(count_stmt)).scalar_one())

    if clean_q and len(clean_q) <= 120:
        db.add(SearchLog(niche_slug=niche, query_text=clean_q, result_count=total_count))
        await db.commit()

    offset = int(cursor) if (cursor and cursor.isdigit()) else 0
    dist_col = (
        (func.ST_Distance(Event.location, origin_geog) / 1000.0).label("distance_km")
        if origin_geog is not None
        else None
    )

    cols = [Event, Niche, User, Venue, Area]
    if dist_col is not None:
        cols.append(dist_col)

    stmt = (
        select(*cols)
        .join(Niche, Niche.id == Event.niche_id)
        .join(User, User.id == Event.organizer_id)
        .outerjoin(Venue, Venue.id == Event.venue_id)
        .outerjoin(Area, Area.id == Event.area_id)
        .where(*conditions)
    )

    if rank_expr is not None:
        stmt = stmt.order_by(rank_expr.desc(), Event.starts_at.asc())
    else:
        stmt = stmt.order_by(Event.starts_at.asc(), Event.created_at.desc())

    stmt = stmt.offset(offset).limit(limit)
    rows = (await db.execute(stmt)).all()

    event_ids = [r[0].id for r in rows]
    niche_slug_by_id = {r[1].id: r[1].slug for r in rows}
    event_niche_by_id = {r[0].id: r[1].id for r in rows}
    tags_map = await _load_tags_map(db, event_ids, niche_slug_by_id, event_niche_by_id)

    items: list[EventSummaryDTO] = []
    for row in rows:
        evt, n_row, org, ven, ar = row[0], row[1], row[2], row[3], row[4]
        d_km = float(row[5]) if dist_col is not None and row[5] is not None else None
        items.append(
            serialize_event_summary(
                event=evt,
                niche=n_row,
                organizer=org,
                tags=tags_map.get(evt.id, []),
                venue=ven,
                area=ar,
                viewer=viewer,
                distance_km=d_km,
            )
        )

    next_cursor = str(offset + limit) if (offset + limit) < total_count else None
    return PaginatedEventsDTO(items=items, totalCount=total_count, nextCursor=next_cursor)


@router.get("/events/batch", response_model=list[EventSummaryDTO])
async def get_events_batch(
    ids: str = Query(default=""),
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> list[EventSummaryDTO]:
    parsed_ids: list[uuid.UUID] = []
    for raw in ids.split(","):
        raw = raw.strip()
        if not raw:
            continue
        try:
            parsed_ids.append(uuid.UUID(raw))
        except ValueError:
            continue

    if not parsed_ids:
        return []

    blocked_ids = await get_blocked_user_ids(db, viewer)
    conditions = [
        Event.id.in_(parsed_ids),
        Event.status.in_(("published", "cancelled")),
    ]
    if blocked_ids:
        conditions.append(Event.organizer_id.notin_(blocked_ids))

    rows = (
        await db.execute(
            select(Event, Niche, User, Venue, Area)
            .join(Niche, Niche.id == Event.niche_id)
            .join(User, User.id == Event.organizer_id)
            .outerjoin(Venue, Venue.id == Event.venue_id)
            .outerjoin(Area, Area.id == Event.area_id)
            .where(*conditions)
            .order_by(Event.starts_at.asc())
        )
    ).all()

    event_ids = [r[0].id for r in rows]
    niche_slug_by_id = {r[1].id: r[1].slug for r in rows}
    event_niche_by_id = {r[0].id: r[1].id for r in rows}
    tags_map = await _load_tags_map(db, event_ids, niche_slug_by_id, event_niche_by_id)

    return [
        serialize_event_summary(
            event=evt,
            niche=n_row,
            organizer=org,
            tags=tags_map.get(evt.id, []),
            venue=ven,
            area=ar,
            viewer=viewer,
        )
        for evt, n_row, org, ven, ar in rows
    ]


@router.get("/events/{event_id}", response_model=EventDetailDTO)
async def get_event_detail(
    event_id: str,
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> EventDetailDTO:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND") from exc

    evt_meta = (
        await db.execute(select(Event.status, Event.organizer_id).where(Event.id == eid))
    ).first()
    if evt_meta is None:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND")

    evt_status, organizer_id = evt_meta
    is_admin = bool(viewer and viewer.role == "admin")

    if evt_status == "deleted" or (evt_status in ("removed", "flagged_hidden") and not is_admin):
        raise AppError("This event has been removed.", status_code=404, code="NOT_FOUND")

    blocked_ids = await get_blocked_user_ids(db, viewer)
    if organizer_id in blocked_ids:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND")

    return await _fetch_and_serialize_detail(db, eid, viewer)


@router.post("/events", response_model=EventDetailDTO, status_code=status.HTTP_201_CREATED)
async def create_event(
    payload: CreateEventPayload,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EventDetailDTO:
    await enforce_rate_limit(
        db,
        bucket_key=f"create_event:{user.id}",
        max_hits=15,
        window_seconds=3600,
        error_message="You have published several events recently. Please wait before posting another.",
    )

    starts_at = payload.startsAt if payload.startsAt.tzinfo else payload.startsAt.replace(tzinfo=UTC)
    ends_at = payload.endsAt if payload.endsAt.tzinfo else payload.endsAt.replace(tzinfo=UTC)
    if ends_at <= starts_at:
        raise AppError(
            "End time must be after start time.",
            status_code=400,
            code="INVALID_TIME_RANGE",
            field_errors={"endsAt": "End time must be after start time."},
        )

    niche, venue, area = await _resolve_niche_area_venue(
        db,
        niche_slug=payload.nicheSlug,
        venue_id_str=payload.venueId,
        area_name=payload.areaName,
        coords=payload.location,
    )

    wish_to_fulfil: Wish | None = None
    if payload.fulfilledWishId:
        try:
            wid = uuid.UUID(payload.fulfilledWishId)
            wish_to_fulfil = (
                await db.execute(select(Wish).where(Wish.id == wid).with_for_update())
            ).scalar_one_or_none()
        except ValueError:
            wish_to_fulfil = None

    resolved_thumb_url = await resolve_event_thumb_url(db, payload.flyerUrl, payload.thumbUrl)
    approx = compute_approx_coords(payload.location, f"{user.id}:{payload.title}")
    event = Event(
        organizer_id=user.id,
        niche_id=niche.id,
        venue_id=venue.id if venue else None,
        area_id=area.id if area else None,
        source_wish_id=wish_to_fulfil.id if wish_to_fulfil else None,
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
        source="user",
    )
    db.add(event)
    await db.flush()

    if payload.tagSlugs:
        valid_tags = (
            await db.execute(
                select(Tag).where(
                    Tag.niche_id == niche.id,
                    Tag.slug.in_(payload.tagSlugs),
                    Tag.is_active.is_(True),
                )
            )
        ).scalars().all()
        for t in valid_tags:
            db.add(EventTag(event_id=event.id, tag_id=t.id))

    if venue is not None:
        venue.usage_count = (venue.usage_count or 0) + 1

    if wish_to_fulfil is not None and wish_to_fulfil.status == "open":
        wish_to_fulfil.status = "fulfilled"
        wish_to_fulfil.fulfilled_by_event_id = event.id
        wish_to_fulfil.updated_at = datetime.now(UTC)

    await db.commit()
    return await _fetch_and_serialize_detail(db, event.id, user)


@router.patch("/events/{event_id}", response_model=EventDetailDTO)
async def update_event(
    event_id: str,
    payload: UpdateEventPayload,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EventDetailDTO:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND") from exc

    event = (
        await db.execute(select(Event).where(Event.id == eid, Event.status != "deleted"))
    ).scalar_one_or_none()
    if event is None:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND")
    if event.organizer_id != user.id and user.role != "admin":
        raise AppError("Only the organizer can edit this event.", status_code=403, code="FORBIDDEN")

    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        event.title = payload.title.strip()
    if "description" in fields and payload.description is not None:
        event.description = payload.description.strip()
    if "startsAt" in fields and payload.startsAt is not None:
        event.starts_at = payload.startsAt if payload.startsAt.tzinfo else payload.startsAt.replace(tzinfo=UTC)
    if "endsAt" in fields and payload.endsAt is not None:
        event.ends_at = payload.endsAt if payload.endsAt.tzinfo else payload.endsAt.replace(tzinfo=UTC)
    if event.ends_at <= event.starts_at:
        raise AppError("End time must be after start time.", status_code=400, code="INVALID_TIME_RANGE")

    if "location" in fields and payload.location is not None:
        event.location = coords_to_wkt(payload.location)
        event.approx_location = coords_to_wkt(compute_approx_coords(payload.location, str(event.id)))
    if "venueId" in fields:
        if payload.venueId:
            try:
                vid = uuid.UUID(payload.venueId)
                ven = (await db.execute(select(Venue).where(Venue.id == vid))).scalar_one_or_none()
                event.venue_id = ven.id if ven else None
            except ValueError:
                event.venue_id = None
        else:
            event.venue_id = None
    if "venueName" in fields and payload.venueName is not None:
        event.custom_venue_name = payload.venueName.strip()
    if "areaName" in fields and payload.areaName is not None:
        event.area_name_override = payload.areaName.strip()
    if "landmarkHint" in fields and payload.landmarkHint is not None:
        event.landmark_hint = payload.landmarkHint.strip()
    if "flyerUrl" in fields or "thumbUrl" in fields:
        next_flyer = payload.flyerUrl if "flyerUrl" in fields else event.cover_url
        next_explicit_thumb = payload.thumbUrl if "thumbUrl" in fields else None
        event.cover_url = next_flyer
        event.thumb_url = await resolve_event_thumb_url(db, next_flyer, next_explicit_thumb)
    if "posterTone" in fields and payload.posterTone is not None:
        event.poster_tone = payload.posterTone

    if "tagSlugs" in fields and payload.tagSlugs is not None:
        await db.execute(delete(EventTag).where(EventTag.event_id == event.id))
        if payload.tagSlugs:
            valid_tags = (
                await db.execute(
                    select(Tag).where(
                        Tag.niche_id == event.niche_id,
                        Tag.slug.in_(payload.tagSlugs),
                    )
                )
            ).scalars().all()
            for t in valid_tags:
                db.add(EventTag(event_id=event.id, tag_id=t.id))

    event.updated_at = datetime.now(UTC)
    await db.commit()
    return await _fetch_and_serialize_detail(db, event.id, user)


@router.post("/events/{event_id}/cancel", response_model=EventDetailDTO)
async def cancel_event(
    event_id: str,
    payload: CancelEventPayload | None = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EventDetailDTO:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND") from exc

    event = (
        await db.execute(select(Event).where(Event.id == eid, Event.status != "deleted"))
    ).scalar_one_or_none()
    if event is None:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND")
    if event.organizer_id != user.id and user.role != "admin":
        raise AppError("Only the organizer can cancel this event.", status_code=403, code="FORBIDDEN")

    event.status = "cancelled"
    event.cancel_reason = (payload.reason.strip() if payload and payload.reason else None) or None
    event.updated_at = datetime.now(UTC)
    await db.commit()
    return await _fetch_and_serialize_detail(db, event.id, user)


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_event(
    event_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    try:
        eid = uuid.UUID(event_id)
    except ValueError as exc:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND") from exc

    event = (
        await db.execute(select(Event).where(Event.id == eid, Event.status != "deleted"))
    ).scalar_one_or_none()
    if event is None:
        raise AppError("Event not found.", status_code=404, code="NOT_FOUND")
    if event.organizer_id != user.id and user.role != "admin":
        raise AppError("Only the organizer can delete this event.", status_code=403, code="FORBIDDEN")

    now = datetime.now(UTC)
    await db.execute(
        update(Event)
        .where(Event.id == eid)
        .values(status="deleted", deleted_at=now, updated_at=now)
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
