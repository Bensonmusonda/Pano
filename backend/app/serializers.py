from datetime import UTC, datetime
import hashlib
import math
from typing import Any
import uuid

from geoalchemy2 import Geography
from geoalchemy2.elements import WKTElement
from geoalchemy2.shape import to_shape
import shapely.wkt
from sqlalchemy import cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Area, Event, Niche, SavedEvent, Tag, User, Venue
from app.schemas import (
    AreaDTO,
    Coordinates,
    EventDetailDTO,
    EventSummaryDTO,
    NicheConfigDTO,
    NicheDefaultFiltersDTO,
    TagDTO,
    UserProfileDTO,
    UserSummaryDTO,
    VenueDTO,
)


def make_initials(display_name: str) -> str:
    parts = [p for p in display_name.strip().split() if p]
    if not parts:
        return "PA"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return f"{parts[0][0]}{parts[-1][0]}".upper()


def to_iso_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC).isoformat().replace("+00:00", "Z")


def geography_to_coords(geog_val: Any) -> Coordinates:
    if isinstance(geog_val, str):
        wkt_part = geog_val.split(";", 1)[1] if ";" in geog_val else geog_val
        point = shapely.wkt.loads(wkt_part)
    else:
        point = to_shape(geog_val)
    return Coordinates(lat=round(float(point.y), 6), lng=round(float(point.x), 6))


def coords_to_wkt(coords: Coordinates) -> WKTElement:
    return WKTElement(f"POINT({coords.lng} {coords.lat})", srid=4326)


def coords_to_geog_expr(coords: Coordinates) -> Any:
    return cast(func.ST_SetSRID(func.ST_MakePoint(coords.lng, coords.lat), 4326), Geography)


def compute_approx_coords(coords: Coordinates, seed_text: str) -> Coordinates:
    """Deterministic ~350-400m spatial privacy offset so private events never reveal
    exact residences while remaining stable across reloads (system-design.md §3.4)."""
    pepper = get_settings().secret_pepper
    digest = hashlib.sha256(f"{seed_text}:{pepper}".encode("utf-8")).digest()
    angle = (int.from_bytes(digest[:4], "big") / 0xFFFFFFFF) * 2.0 * math.pi
    dist_m = 250.0 + (int.from_bytes(digest[4:8], "big") / 0xFFFFFFFF) * 200.0
    d_lat = (dist_m * math.cos(angle)) / 111_320.0
    cos_lat = max(0.2, math.cos(math.radians(coords.lat)))
    d_lng = (dist_m * math.sin(angle)) / (111_320.0 * cos_lat)
    return Coordinates(lat=round(coords.lat + d_lat, 4), lng=round(coords.lng + d_lng, 4))


def serialize_tag(tag: Tag, niche_slug: str) -> TagDTO:
    return TagDTO(
        id=str(tag.id),
        nicheSlug=niche_slug,
        name=tag.name,
        slug=tag.slug,
        isActive=bool(tag.is_active),
    )


def serialize_niche(niche: Niche) -> NicheConfigDTO:
    cfg = niche.default_filter_config or {}
    filters = NicheDefaultFiltersDTO(
        datePreset=cfg.get("datePreset", "upcoming"),
        radiusKm=float(cfg.get("radiusKm", 15)),
        defaultTagSlugs=list(cfg.get("defaultTagSlugs", [])),
    )
    return NicheConfigDTO(
        id=str(niche.id),
        slug=niche.slug,
        name=niche.name,
        cityName=niche.city_name,
        defaultTimezone=niche.default_timezone,
        heroCopy=niche.hero_copy,
        emptyStateCopy=niche.empty_state_copy,
        defaultCenter=geography_to_coords(niche.default_center),
        defaultZoom=float(niche.default_zoom),
        defaultFilterConfig=filters,
        wishesEnabled=bool(niche.wishes_enabled),
        isDefault=bool(niche.is_default),
        isEnabled=bool(niche.is_enabled),
    )


def serialize_area(area: Area) -> AreaDTO:
    subtitle = area.subtitle or " · ".join(area.aliases or [])
    return AreaDTO(
        id=str(area.id),
        name=area.name,
        slug=area.slug,
        subtitle=subtitle,
        center=geography_to_coords(area.center),
        defaultZoom=float(area.default_zoom),
    )


def serialize_venue(venue: Venue, area_name: str | None) -> VenueDTO:
    return VenueDTO(
        id=str(venue.id),
        name=venue.name,
        areaName=area_name or "Lusaka",
        landmarkHint=venue.landmark_hint or "",
        location=geography_to_coords(venue.location),
    )


def serialize_user_summary(user: User) -> UserSummaryDTO:
    role = "admin" if user.role == "admin" else "member"
    return UserSummaryDTO(
        id=str(user.id),
        displayName=user.display_name,
        initials=make_initials(user.display_name),
        avatarUrl=user.avatar_url,
        bio=user.bio or "",
        role=role,
        isSuspended=(user.status == "suspended") or None,
    )


async def serialize_user_profile(db: AsyncSession, user: User) -> UserProfileDTO:
    saved_rows = (
        await db.execute(
            select(SavedEvent.event_id)
            .where(SavedEvent.user_id == user.id)
            .order_by(SavedEvent.created_at.desc())
        )
    ).scalars().all()

    role = "admin" if user.role == "admin" else "member"
    theme = user.theme_preference if user.theme_preference in ("system", "light", "dark") else "system"

    return UserProfileDTO(
        id=str(user.id),
        email=str(user.email or ""),
        displayName=user.display_name,
        initials=make_initials(user.display_name),
        avatarUrl=user.avatar_url,
        bio=user.bio or "",
        role=role,
        isSuspended=(user.status == "suspended") or None,
        themePreference=theme,  # type: ignore[arg-type]
        savedEventIds=[str(eid) for eid in saved_rows],
        hasPassword=bool(user.password_hash),
        createdAt=to_iso_utc(user.created_at),
    )


def _map_event_status(db_status: str) -> str:
    if db_status == "cancelled":
        return "cancelled"
    if db_status in ("removed", "deleted", "flagged_hidden"):
        return "removed"
    return "published"


def serialize_event_summary(
    event: Event,
    niche: Niche,
    organizer: User,
    tags: list[TagDTO],
    venue: Venue | None,
    area: Area | None,
    viewer: User | None = None,
    distance_km: float | None = None,
) -> EventSummaryDTO:
    is_owner_or_admin = bool(
        viewer and (viewer.id == event.organizer_id or viewer.role == "admin")
    )
    is_masked_private = event.visibility == "private" and not is_owner_or_admin

    if is_masked_private:
        coords = geography_to_coords(event.approx_location)
        venue_id = None
        venue_name = area.name if area else (event.area_name_override or "Private location")
        landmark_hint = "Exact location shared with approved guests"
    else:
        coords = geography_to_coords(event.location)
        venue_id = str(event.venue_id) if event.venue_id else None
        venue_name = (
            event.custom_venue_name
            or (venue.name if venue else None)
            or (area.name if area else "Lusaka")
        )
        landmark_hint = event.landmark_hint

    area_name = event.area_name_override or (area.name if area else "Lusaka")
    tone = event.poster_tone if event.poster_tone in ("eucalyptus", "chalk", "sand", "slate", "clay") else "eucalyptus"
    source = "admin_seeded" if event.source == "admin_seeded" else "user"

    return EventSummaryDTO(
        id=str(event.id),
        nicheSlug=niche.slug,
        title=event.title,
        startsAt=to_iso_utc(event.starts_at),
        endsAt=to_iso_utc(event.ends_at),
        timezone=niche.default_timezone,
        location=coords,
        venueId=venue_id,
        venueName=venue_name,
        areaName=area_name,
        landmarkHint=landmark_hint,
        flyerUrl=event.cover_url,
        thumbUrl=event.thumb_url or event.cover_url,
        posterTone=tone,  # type: ignore[arg-type]
        tags=tags,
        status=_map_event_status(event.status),  # type: ignore[arg-type]
        cancelReason=event.cancel_reason,
        source=source,  # type: ignore[arg-type]
        organizer=serialize_user_summary(organizer),
        distanceKm=round(distance_km, 2) if distance_km is not None else None,
    )


def serialize_event_detail(
    event: Event,
    niche: Niche,
    organizer: User,
    tags: list[TagDTO],
    venue: Venue | None,
    area: Area | None,
    viewer: User | None = None,
    distance_km: float | None = None,
) -> EventDetailDTO:
    summary = serialize_event_summary(
        event=event,
        niche=niche,
        organizer=organizer,
        tags=tags,
        venue=venue,
        area=area,
        viewer=viewer,
        distance_km=distance_km,
    )
    can_edit = bool(viewer and (viewer.id == event.organizer_id or viewer.role == "admin"))
    return EventDetailDTO(
        **summary.model_dump(),
        description=event.description,
        canEdit=can_edit,
        seededSourceNote=event.seeded_source_note,
        createdAt=to_iso_utc(event.created_at),
        updatedAt=to_iso_utc(event.updated_at),
    )
