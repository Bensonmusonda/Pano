from datetime import UTC, datetime, timedelta
import uuid

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.errors import AppError
from app.models import Block, Event, Report, User
from app.schemas import SafetyReportDTO, SubmitReportPayload, UserSummaryDTO
from app.security import (
    enforce_rate_limit,
    get_current_user,
    get_optional_user,
    hash_client_ip,
)
from app.serializers import serialize_user_summary, to_iso_utc

router = APIRouter(tags=["Safety"])


async def serialize_safety_report(db: AsyncSession, report: Report) -> SafetyReportDTO:
    if report.target_type == "event":
        target_label = (
            await db.execute(select(Event.title).where(Event.id == report.target_id))
        ).scalar_one_or_none() or str(report.target_id)
    else:
        target_label = (
            await db.execute(select(User.display_name).where(User.id == report.target_id))
        ).scalar_one_or_none() or str(report.target_id)

    reporter_name = "Community member"
    if report.reporter_id:
        r_name = (
            await db.execute(select(User.display_name).where(User.id == report.reporter_id))
        ).scalar_one_or_none()
        if r_name:
            reporter_name = r_name

    return SafetyReportDTO(
        id=str(report.id),
        targetType=report.target_type,  # type: ignore[arg-type]
        targetId=str(report.target_id),
        targetLabel=target_label,
        reason=report.reason,
        details=report.details,
        reporterId=str(report.reporter_id) if report.reporter_id else "anonymous",
        reporterName=reporter_name,
        status=report.status,  # type: ignore[arg-type]
        resolutionAction=report.resolution_action,  # type: ignore[arg-type]
        resolutionNote=report.resolution_note,
        createdAt=to_iso_utc(report.created_at),
        resolvedAt=to_iso_utc(report.resolved_at) if report.resolved_at else None,
    )


@router.post("/reports", response_model=SafetyReportDTO, status_code=status.HTTP_201_CREATED)
async def submit_report(
    payload: SubmitReportPayload,
    request: Request,
    viewer: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> SafetyReportDTO:
    ip_hash = hash_client_ip(request)
    actor_key = str(viewer.id) if viewer else ip_hash

    await enforce_rate_limit(
        db,
        bucket_key=f"report:{actor_key}",
        max_hits=10,
        window_seconds=3600,
    )

    try:
        target_uid = uuid.UUID(payload.targetId)
    except ValueError as exc:
        raise AppError("Reported item not found.", status_code=404, code="NOT_FOUND") from exc

    if payload.targetType == "event":
        target_evt = (await db.execute(select(Event).where(Event.id == target_uid))).scalar_one_or_none()
        if target_evt is None:
            raise AppError("Event not found.", status_code=404, code="NOT_FOUND")
    else:
        target_usr = (await db.execute(select(User).where(User.id == target_uid))).scalar_one_or_none()
        if target_usr is None:
            raise AppError("User not found.", status_code=404, code="NOT_FOUND")

    if viewer is not None:
        existing_open = (
            await db.execute(
                select(Report).where(
                    Report.reporter_id == viewer.id,
                    Report.target_type == payload.targetType,
                    Report.target_id == target_uid,
                    Report.status == "open",
                )
            )
        ).scalar_one_or_none()
        if existing_open is not None:
            return await serialize_safety_report(db, existing_open)

    report = Report(
        reporter_id=viewer.id if viewer else None,
        reporter_ip_hash=ip_hash,
        target_type=payload.targetType,
        target_id=target_uid,
        reason=payload.reason.strip(),
        details=payload.details.strip() if payload.details else None,
        status="open",
    )
    db.add(report)
    await db.flush()

    # Auto-quarantine event if >= 3 distinct reporters flag it within 24 hours (system-design.md §3.5)
    if payload.targetType == "event":
        cutoff = datetime.now(UTC) - timedelta(hours=24)
        distinct_expr = func.count(
            func.distinct(
                func.coalesce(func.cast(Report.reporter_id, Report.reason.type), Report.reporter_ip_hash)
            )
        )
        distinct_reporters = int(
            (
                await db.execute(
                    select(distinct_expr).where(
                        Report.target_type == "event",
                        Report.target_id == target_uid,
                        Report.status == "open",
                        Report.created_at >= cutoff,
                    )
                )
            ).scalar_one()
        )
        if distinct_reporters >= 3:
            evt_row = (await db.execute(select(Event).where(Event.id == target_uid))).scalar_one_or_none()
            if evt_row and evt_row.status == "published":
                evt_row.status = "flagged_hidden"
                evt_row.updated_at = datetime.now(UTC)

    dto = await serialize_safety_report(db, report)
    await db.commit()
    return dto


@router.put("/blocks/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def block_user(
    user_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    try:
        target_uid = uuid.UUID(user_id)
    except ValueError as exc:
        raise AppError("User not found.", status_code=404, code="NOT_FOUND") from exc

    if target_uid == user.id:
        raise AppError("You cannot block your own account.", status_code=400, code="SELF_BLOCK")

    target = (await db.execute(select(User.id).where(User.id == target_uid))).scalar_one_or_none()
    if target is None:
        raise AppError("User not found.", status_code=404, code="NOT_FOUND")

    existing = (
        await db.execute(
            select(Block).where(Block.blocker_id == user.id, Block.blocked_id == target_uid)
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(Block(blocker_id=user.id, blocked_id=target_uid))
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/blocks/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unblock_user(
    user_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    try:
        target_uid = uuid.UUID(user_id)
    except ValueError:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    await db.execute(
        delete(Block).where(Block.blocker_id == user.id, Block.blocked_id == target_uid)
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/blocks", response_model=list[UserSummaryDTO])
async def list_blocked_users(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[UserSummaryDTO]:
    rows = (
        await db.execute(
            select(User)
            .join(Block, Block.blocked_id == User.id)
            .where(Block.blocker_id == user.id, User.status != "deleted")
            .order_by(Block.created_at.desc())
        )
    ).scalars().all()
    return [serialize_user_summary(u) for u in rows]
