from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Area, Venue
from app.schemas import Coordinates, VenueDTO
from app.serializers import coords_to_geog_expr, serialize_venue

router = APIRouter(tags=["Venues"])


@router.get("/venues", response_model=list[VenueDTO])
async def search_venues(
    q: str | None = Query(default=None),
    lat: float | None = Query(default=None, ge=-90.0, le=90.0),
    lng: float | None = Query(default=None, ge=-180.0, le=180.0),
    limit: int = Query(default=10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> list[VenueDTO]:
    clean_q = (q or "").strip()
    stmt = (
        select(Venue, Area.name)
        .outerjoin(Area, Area.id == Venue.area_id)
        .where(Venue.status == "active")
    )

    if clean_q:
        like_pat = f"%{clean_q}%"
        sim_expr = func.similarity(Venue.name, clean_q)
        stmt = stmt.where(
            or_(
                sim_expr > 0.18,
                Venue.name.ilike(like_pat),
                Area.name.ilike(like_pat),
                Venue.landmark_hint.ilike(like_pat),
            )
        )
    else:
        sim_expr = None

    if lat is not None and lng is not None:
        origin = coords_to_geog_expr(Coordinates(lat=lat, lng=lng))
        dist_expr = func.ST_Distance(Venue.location, origin)
        stmt = stmt.order_by(dist_expr.asc(), Venue.usage_count.desc())
    elif sim_expr is not None:
        stmt = stmt.order_by(sim_expr.desc(), Venue.usage_count.desc(), Venue.name.asc())
    else:
        stmt = stmt.order_by(Venue.usage_count.desc(), Venue.name.asc())

    stmt = stmt.limit(limit)
    rows = (await db.execute(stmt)).all()
    return [serialize_venue(venue, area_name) for venue, area_name in rows]
