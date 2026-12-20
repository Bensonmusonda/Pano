from datetime import UTC, datetime, timedelta
import hashlib
import logging
import secrets
import time
from urllib.parse import urlparse
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, Request, Response
from sqlalchemy import or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.errors import AppError
from app.models import AuthSession, Block, User

logger = logging.getLogger("pano.security")
_pwd_hasher = PasswordHasher()
_PRUNE_INTERVAL_SECONDS = 3600.0
_last_prune_monotonic: float = 0.0
_MUTATING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def hash_password(password: str) -> str:
    return _pwd_hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    try:
        return _pwd_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def hash_otp_code(destination: str, code: str) -> str:
    pepper = get_settings().secret_pepper
    payload = f"{destination.lower().strip()}:{code.strip()}:{pepper}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def hash_client_ip(request: Request) -> str:
    pepper = get_settings().secret_pepper
    forwarded = request.headers.get("x-forwarded-for", "")
    client_ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "local")
    return hashlib.sha256(f"{client_ip}:{pepper}".encode("utf-8")).hexdigest()[:32]


def hash_guest_actor_id(raw_guest_id: str) -> str:
    pepper = get_settings().secret_pepper
    cleaned = raw_guest_id.strip()[:120]
    digest = hashlib.sha256(f"guest:{cleaned}:{pepper}".encode("utf-8")).hexdigest()[:32]
    return f"g_{digest}"


def _extract_request_origin(request: Request) -> str | None:
    origin = (request.headers.get("origin") or "").strip()
    if origin:
        return origin.rstrip("/").lower()
    referer = (request.headers.get("referer") or "").strip()
    if referer:
        parsed = urlparse(referer)
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}".lower()
    return None


def verify_cookie_csrf_origin(request: Request) -> None:
    """Protect cookie-authenticated mutating requests from cross-site CSRF when
    no Authorization: Bearer header is sent."""
    if request.method.upper() not in _MUTATING_METHODS:
        return
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer ") and auth_header[7:].strip():
        return
    settings = get_settings()
    if not request.cookies.get(settings.session_cookie_name):
        return

    req_origin = _extract_request_origin(request)
    if not req_origin:
        return

    allowed = {o.rstrip("/").lower() for o in settings.cors_origin_list}
    if request.url.scheme and request.url.netloc:
        allowed.add(f"{request.url.scheme}://{request.url.netloc}".lower())

    if req_origin not in allowed:
        raise AppError(
            "Request origin is not allowed for cookie-authenticated changes.",
            status_code=403,
            code="CSRF_ORIGIN_MISMATCH",
        )


async def maybe_prune_ephemeral_tables(db: AsyncSession) -> None:
    """Opportunistically prune expired rate-limit, OTP, and search log rows at most once per hour."""
    global _last_prune_monotonic
    now_mono = time.monotonic()
    if _last_prune_monotonic and (now_mono - _last_prune_monotonic) < _PRUNE_INTERVAL_SECONDS:
        return
    _last_prune_monotonic = now_mono

    now = datetime.now(UTC)
    day_cutoff = now - timedelta(hours=24)
    search_cutoff = now - timedelta(days=30)
    try:
        await db.execute(
            text("DELETE FROM rate_limit_buckets WHERE window_start < :cutoff"),
            {"cutoff": day_cutoff},
        )
        await db.execute(
            text(
                "DELETE FROM auth_otp_codes "
                "WHERE expires_at < :cutoff OR (consumed_at IS NOT NULL AND consumed_at < :cutoff)"
            ),
            {"cutoff": day_cutoff},
        )
        await db.execute(
            text("DELETE FROM search_logs WHERE created_at < :cutoff"),
            {"cutoff": search_cutoff},
        )
    except Exception:
        logger.debug("Ephemeral table prune skipped", exc_info=True)


async def enforce_rate_limit(
    db: AsyncSession,
    bucket_key: str,
    max_hits: int,
    window_seconds: int,
    error_message: str = "Too many requests. Please wait a moment and try again.",
) -> None:
    now = datetime.now(UTC)
    epoch_win = int(now.timestamp()) // window_seconds * window_seconds
    win_start = datetime.fromtimestamp(epoch_win, tz=UTC)

    stmt = text(
        """
        INSERT INTO rate_limit_buckets (bucket_key, window_start, hit_count)
        VALUES (:bucket_key, :window_start, 1)
        ON CONFLICT (bucket_key, window_start)
        DO UPDATE SET hit_count = rate_limit_buckets.hit_count + 1
        RETURNING hit_count
        """
    )
    res = await db.execute(stmt, {"bucket_key": bucket_key, "window_start": win_start})
    hits = int(res.scalar_one())
    await maybe_prune_ephemeral_tables(db)
    if hits > max_hits:
        await db.commit()
        raise AppError(error_message, status_code=429, code="RATE_LIMITED")


def _append_partitioned_attribute(response: Response, cookie_name: str) -> None:
    prefix = f"{cookie_name}=".encode("latin-1")
    updated: list[tuple[bytes, bytes]] = []
    for k, v in response.raw_headers:
        if k.lower() == b"set-cookie" and v.startswith(prefix) and b"partitioned" not in v.lower():
            v = v + b"; Partitioned"
        updated.append((k, v))
    response.raw_headers[:] = updated


async def create_user_session(
    db: AsyncSession,
    user: User,
    request: Request,
    response: Response,
) -> str:
    settings = get_settings()
    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(UTC) + timedelta(days=settings.session_ttl_days)
    session_row = AuthSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        user_agent=(request.headers.get("user-agent") or "")[:300] or None,
        expires_at=expires_at,
    )
    db.add(session_row)
    await db.flush()

    max_age = settings.session_ttl_days * 86400
    samesite = settings.session_cookie_samesite
    secure = True if samesite == "none" else settings.session_cookie_secure
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        max_age=max_age,
        httponly=True,
        secure=secure,
        samesite=samesite,
        domain=settings.session_cookie_domain or None,
        path="/",
    )
    if samesite == "none" and secure:
        _append_partitioned_attribute(response, settings.session_cookie_name)
    return raw_token


def clear_session_cookie(response: Response) -> None:
    settings = get_settings()
    samesite = settings.session_cookie_samesite
    secure = True if samesite == "none" else settings.session_cookie_secure
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        secure=secure,
        samesite=samesite,
        domain=settings.session_cookie_domain or None,
    )
    if samesite == "none" and secure:
        _append_partitioned_attribute(response, settings.session_cookie_name)


def extract_session_token(request: Request) -> str | None:
    settings = get_settings()
    cookie_tok = request.cookies.get(settings.session_cookie_name)
    if cookie_tok:
        return cookie_tok
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip() or None
    return None


async def get_optional_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> User | None:
    raw_token = extract_session_token(request)
    if not raw_token:
        return None

    now = datetime.now(UTC)
    tok_hash = hash_token(raw_token)
    stmt = (
        select(User)
        .join(AuthSession, AuthSession.user_id == User.id)
        .where(
            AuthSession.token_hash == tok_hash,
            AuthSession.revoked_at.is_(None),
            AuthSession.expires_at > now,
            User.status == "active",
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_current_user(
    user: User | None = Depends(get_optional_user),
) -> User:
    if user is None:
        raise AppError("Please sign in to continue.", status_code=401, code="UNAUTHORIZED")
    return user


async def require_admin(
    user: User = Depends(get_current_user),
) -> User:
    if user.role != "admin":
        raise AppError("Admin permission is required for this action.", status_code=403, code="FORBIDDEN")
    return user


async def get_blocked_user_ids(db: AsyncSession, viewer: User | None) -> set[uuid.UUID]:
    if viewer is None:
        return set()
    stmt = select(Block.blocker_id, Block.blocked_id).where(
        or_(Block.blocker_id == viewer.id, Block.blocked_id == viewer.id)
    )
    rows = (await db.execute(stmt)).all()
    blocked: set[uuid.UUID] = set()
    for blocker_id, blocked_id in rows:
        if blocker_id != viewer.id:
            blocked.add(blocker_id)
        if blocked_id != viewer.id:
            blocked.add(blocked_id)
    return blocked
