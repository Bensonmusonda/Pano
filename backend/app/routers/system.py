from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Area, Niche, Tag
from app.schemas import AppConfigDTO, AreaDTO, TagDTO
from app.serializers import serialize_area, serialize_niche, serialize_tag, to_iso_utc

router = APIRouter(tags=["System"])


@router.api_route("/health", methods=["GET", "HEAD"])
async def health_check(db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    res = await db.execute(text("SELECT PostGIS_Version()"))
    postgis_ver = str(res.scalar_one())
    return {
        "status": "ok",
        "db": "ok",
        "postgisVersion": postgis_ver,
        "timestamp": to_iso_utc(datetime.now(UTC)),
    }


@router.get("/config", response_model=AppConfigDTO)
async def get_app_config(
    niche: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> AppConfigDTO:
    niches_rows = (
        await db.execute(select(Niche).order_by(Niche.is_default.desc(), Niche.created_at.asc()))
    ).scalars().all()

    enabled = [n for n in niches_rows if n.is_enabled]
    active: Niche | None = None
    if niche:
        active = next((n for n in enabled if n.slug == niche), None)
    if active is None:
        active = next((n for n in enabled if n.is_default), None)
    if active is None:
        active = enabled[0] if enabled else niches_rows[0]

    tags_rows = (
        await db.execute(
            select(Tag)
            .where(
                Tag.niche_id == active.id,
                Tag.is_active.is_(True),
                Tag.approval_status == "approved",
            )
            .order_by(Tag.display_order.asc(), Tag.name.asc())
        )
    ).scalars().all()

    return AppConfigDTO(
        activeNiche=serialize_niche(active),
        enabledNiches=[serialize_niche(n) for n in enabled],
        allNiches=[serialize_niche(n) for n in niches_rows],
        tags=[serialize_tag(t, active.slug) for t in tags_rows],
    )


@router.get("/tags", response_model=list[TagDTO])
async def list_tags(
    niche: str | None = Query(default=None),
    includeInactive: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
) -> list[TagDTO]:
    niche_stmt = select(Niche)
    if niche:
        niche_stmt = niche_stmt.where(Niche.slug == niche)
    else:
        niche_stmt = niche_stmt.where(Niche.is_default.is_(True))
    niche_row = (await db.execute(niche_stmt)).scalars().first()
    if niche_row is None:
        niche_row = (await db.execute(select(Niche).order_by(Niche.created_at.asc()))).scalars().first()
    if niche_row is None:
        return []

    stmt = select(Tag).where(Tag.niche_id == niche_row.id)
    if not includeInactive:
        stmt = stmt.where(Tag.is_active.is_(True), Tag.approval_status == "approved")
    stmt = stmt.order_by(Tag.display_order.asc(), Tag.name.asc())

    rows = (await db.execute(stmt)).scalars().all()
    return [serialize_tag(t, niche_row.slug) for t in rows]


@router.get("/areas", response_model=list[AreaDTO])
async def search_areas(
    q: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[AreaDTO]:
    clean_q = (q or "").strip()
    if not clean_q:
        rows = (
            await db.execute(
                select(Area).where(Area.is_active.is_(True)).order_by(Area.name.asc())
            )
        ).scalars().all()
        return [serialize_area(a) for a in rows]

    like_pat = f"%{clean_q}%"
    sim_expr = func.similarity(Area.name, clean_q)
    aliases_str = func.array_to_string(Area.aliases, " ")

    stmt = (
        select(Area)
        .where(
            Area.is_active.is_(True),
            or_(
                sim_expr > 0.20,
                Area.name.ilike(like_pat),
                Area.subtitle.ilike(like_pat),
                Area.slug.ilike(like_pat),
                aliases_str.ilike(like_pat),
            ),
        )
        .order_by(sim_expr.desc(), Area.name.asc())
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [serialize_area(a) for a in rows]
