from datetime import UTC, datetime, timedelta
import secrets

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.errors import AppError
from app.models import AuthOtpCode, AuthSession, User
from app.schemas import (
    AuthResponseDTO,
    LoginPasswordPayload,
    OtpRequestPayload,
    OtpVerifyPayload,
    RegisterPasswordPayload,
    ResetPasswordPayload,
)
from app.security import (
    clear_session_cookie,
    create_user_session,
    enforce_rate_limit,
    extract_session_token,
    hash_client_ip,
    hash_otp_code,
    hash_password,
    hash_token,
    verify_password,
)
from app.serializers import serialize_user_profile
from app.services.email import send_otp_email

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/otp/request")
async def request_email_otp(
    payload: OtpRequestPayload,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    settings = get_settings()
    email = str(payload.email).strip().lower()
    ip_hash = hash_client_ip(request)

    await enforce_rate_limit(
        db,
        bucket_key=f"otp_email:{email}",
        max_hits=5,
        window_seconds=900,
        error_message="Too many verification codes requested. Wait a few minutes and try again.",
    )
    await enforce_rate_limit(
        db,
        bucket_key=f"otp_ip:{ip_hash}",
        max_hits=15,
        window_seconds=900,
    )

    code = f"{secrets.randbelow(1_000_000):06d}"
    otp_row = AuthOtpCode(
        destination=email,
        channel="email",
        purpose="login",
        code_hash=hash_otp_code(email, code),
        attempts=0,
        expires_at=datetime.now(UTC) + timedelta(minutes=10),
    )
    db.add(otp_row)
    await db.commit()

    await send_otp_email(email, code)

    result: dict[str, object] = {"sent": True}
    if settings.dev_expose_otp_hint and settings.env != "production":
        result["demoHint"] = f"Dev OTP code: {code}"
    return result


@router.post("/otp/verify", response_model=AuthResponseDTO)
async def verify_email_otp(
    payload: OtpVerifyPayload,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthResponseDTO:
    settings = get_settings()
    email = str(payload.email).strip().lower()
    code = payload.code.strip()
    now = datetime.now(UTC)

    otp_row = (
        await db.execute(
            select(AuthOtpCode)
            .where(
                AuthOtpCode.destination == email,
                AuthOtpCode.channel == "email",
                AuthOtpCode.consumed_at.is_(None),
            )
            .order_by(AuthOtpCode.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    if otp_row is None or otp_row.expires_at <= now:
        raise AppError(
            "Verification code expired or not found. Please request a new code.",
            status_code=400,
            code="OTP_EXPIRED",
        )

    if otp_row.attempts >= 5:
        raise AppError(
            "Too many incorrect attempts. Please request a new verification code.",
            status_code=429,
            code="OTP_LOCKED",
        )

    is_dev_shortcut = (
        settings.env != "production"
        and settings.dev_expose_otp_hint
        and not settings.brevo_api_key
        and not settings.resend_api_key
        and not settings.smtp_host
        and code == "123456"
    )

    if not is_dev_shortcut and otp_row.code_hash != hash_otp_code(email, code):
        otp_row.attempts += 1
        await db.commit()
        raise AppError(
            "Incorrect verification code. Check your email and try again.",
            status_code=400,
            code="INVALID_OTP",
        )

    otp_row.consumed_at = now

    user = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    is_new_user = False

    if user is None:
        is_new_user = True
        is_admin = email in settings.admin_email_set
        raw_name = (payload.displayName or "").strip()
        if len(raw_name) < 2:
            fallback_prefix = email.split("@")[0][:40]
            raw_name = "Pano Admin" if is_admin else (fallback_prefix if len(fallback_prefix) >= 2 else "Lusaka Member")
        user = User(
            email=email,
            display_name=raw_name[:60],
            bio="Lusaka events curator & community moderator." if is_admin else "",
            role="admin" if is_admin else "member",
            status="active",
            email_verified_at=now,
        )
        db.add(user)
        await db.flush()
    else:
        if user.status == "suspended":
            raise AppError("This account has been suspended.", status_code=403, code="ACCOUNT_SUSPENDED")
        if user.status == "deleted":
            raise AppError("This account is closed.", status_code=403, code="ACCOUNT_DELETED")
        if user.email_verified_at is None:
            user.email_verified_at = now
        if email in settings.admin_email_set and user.role != "admin":
            user.role = "admin"

    raw_token = await create_user_session(db, user, request, response)
    profile = await serialize_user_profile(db, user)
    await db.commit()
    return AuthResponseDTO(user=profile, isNewUser=is_new_user, sessionToken=raw_token)


@router.post("/register", response_model=AuthResponseDTO)
async def register_with_password(
    payload: RegisterPasswordPayload,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthResponseDTO:
    email = str(payload.email).strip().lower()
    ip_hash = hash_client_ip(request)

    await enforce_rate_limit(db, bucket_key=f"register_ip:{ip_hash}", max_hits=10, window_seconds=900)

    existing = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
    if existing is not None:
        raise AppError(
            "An account with this email already exists.",
            status_code=409,
            code="EMAIL_EXISTS",
        )

    # Admin privileges are only granted after verified email ownership (OTP verify).
    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        display_name=payload.displayName.strip(),
        bio="",
        role="member",
        status="active",
    )
    db.add(user)
    await db.flush()

    raw_token = await create_user_session(db, user, request, response)
    profile = await serialize_user_profile(db, user)
    await db.commit()
    return AuthResponseDTO(user=profile, isNewUser=True, sessionToken=raw_token)


@router.post("/login", response_model=AuthResponseDTO)
async def login_with_password(
    payload: LoginPasswordPayload,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthResponseDTO:
    email = str(payload.email).strip().lower()
    ip_hash = hash_client_ip(request)

    await enforce_rate_limit(db, bucket_key=f"login_ip:{ip_hash}", max_hits=15, window_seconds=900)

    user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise AppError("Invalid email or password.", status_code=401, code="INVALID_CREDENTIALS")
    if user.status == "suspended":
        raise AppError("This account has been suspended.", status_code=403, code="ACCOUNT_SUSPENDED")
    if user.status == "deleted":
        raise AppError("Invalid email or password.", status_code=401, code="INVALID_CREDENTIALS")

    raw_token = await create_user_session(db, user, request, response)
    profile = await serialize_user_profile(db, user)
    await db.commit()
    return AuthResponseDTO(user=profile, sessionToken=raw_token)


@router.post("/password/reset", response_model=AuthResponseDTO)
async def reset_password_with_otp(
    payload: ResetPasswordPayload,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthResponseDTO:
    settings = get_settings()
    email = str(payload.email).strip().lower()
    code = payload.code.strip()
    now = datetime.now(UTC)
    ip_hash = hash_client_ip(request)

    await enforce_rate_limit(
        db,
        bucket_key=f"pw_reset_ip:{ip_hash}",
        max_hits=10,
        window_seconds=900,
    )
    await enforce_rate_limit(
        db,
        bucket_key=f"pw_reset_email:{email}",
        max_hits=6,
        window_seconds=900,
    )

    otp_row = (
        await db.execute(
            select(AuthOtpCode)
            .where(
                AuthOtpCode.destination == email,
                AuthOtpCode.channel == "email",
                AuthOtpCode.consumed_at.is_(None),
            )
            .order_by(AuthOtpCode.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    if otp_row is None or otp_row.expires_at <= now:
        raise AppError(
            "Verification code expired or not found. Please request a new code.",
            status_code=400,
            code="OTP_EXPIRED",
        )

    if otp_row.attempts >= 5:
        raise AppError(
            "Too many incorrect attempts. Please request a new verification code.",
            status_code=429,
            code="OTP_LOCKED",
        )

    is_dev_shortcut = (
        settings.env != "production"
        and settings.dev_expose_otp_hint
        and not settings.brevo_api_key
        and not settings.resend_api_key
        and not settings.smtp_host
        and code == "123456"
    )

    if not is_dev_shortcut and otp_row.code_hash != hash_otp_code(email, code):
        otp_row.attempts += 1
        await db.commit()
        raise AppError(
            "Incorrect verification code. Check your email and try again.",
            status_code=400,
            code="INVALID_OTP",
        )

    otp_row.consumed_at = now

    user = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if user is None or user.status == "deleted":
        await db.commit()
        raise AppError(
            "No active account found for this email. Create an account instead.",
            status_code=404,
            code="ACCOUNT_NOT_FOUND",
        )
    if user.status == "suspended":
        await db.commit()
        raise AppError("This account has been suspended.", status_code=403, code="ACCOUNT_SUSPENDED")

    user.password_hash = hash_password(payload.newPassword)
    if user.email_verified_at is None:
        user.email_verified_at = now
    if email in settings.admin_email_set and user.role != "admin":
        user.role = "admin"
    user.updated_at = now

    # Revoke all previous sessions when a password is reset
    await db.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )

    raw_token = await create_user_session(db, user, request, response)
    profile = await serialize_user_profile(db, user)
    await db.commit()
    return AuthResponseDTO(user=profile, sessionToken=raw_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> Response:
    raw_token = extract_session_token(request)
    if raw_token:
        tok_hash = hash_token(raw_token)
        await db.execute(
            update(AuthSession)
            .where(AuthSession.token_hash == tok_hash, AuthSession.revoked_at.is_(None))
            .values(revoked_at=datetime.now(UTC))
        )
        await db.commit()
    clear_session_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
