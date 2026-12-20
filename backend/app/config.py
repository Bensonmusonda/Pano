from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_asyncpg_url(raw_url: str) -> str:
    """Convert standard postgres:// / postgresql:// URLs (e.g. Aiven, Supabase, Render)
    into asyncpg-compatible URLs (`postgresql+asyncpg://` + `ssl=require`)."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parsed = urlparse(url)
    if not parsed.query:
        return url

    params = parse_qsl(parsed.query, keep_blank_values=True)
    new_params: list[tuple[str, str]] = []
    has_ssl = any(k == "ssl" for k, _ in params)

    for k, v in params:
        if k == "sslmode":
            if not has_ssl and v in ("require", "verify-ca", "verify-full"):
                new_params.append(("ssl", "require"))
                has_ssl = True
            elif not has_ssl and v == "disable":
                new_params.append(("ssl", "disable"))
                has_ssl = True
            continue
        if k == "channel_binding":
            continue
        new_params.append((k, v))

    rebuilt = parsed._replace(query=urlencode(new_params))
    return urlunparse(rebuilt)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    env: str = "development"
    database_url: str = "postgresql+asyncpg://pano:pano_dev_password@127.0.0.1:5433/pano"
    db_pool_size: int = 4
    db_max_overflow: int = 4
    db_pool_recycle: int = 300

    session_cookie_name: str = "pano_session"
    session_cookie_secure: bool = False
    session_cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    session_cookie_domain: str | None = None
    session_ttl_days: int = 30
    secret_pepper: str = "pano-dev-pepper-replace-in-production-32b"
    dev_expose_otp_hint: bool = True
    admin_emails: str = "admin@pano.zm"

    cors_origins: str = (
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:5173,http://127.0.0.1:5173"
    )
    public_base_url: str = "http://localhost:8000"

    storage_backend: str = "local"  # "local" | "s3" | "r2"
    local_storage_root: str = str(Path(__file__).resolve().parents[1] / "storage")

    # Generic S3-compatible object storage (Backblaze B2, Cloudflare R2, AWS S3, MinIO)
    s3_endpoint_url: str = ""
    s3_region: str = "auto"
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_bucket_name: str = ""
    s3_public_base_url: str = ""
    s3_key_prefix: str = ""

    # Legacy Cloudflare R2 aliases (used automatically if s3_* fields are omitted)
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = "pano-media"
    r2_public_base_url: str = ""

    # Email OTP delivery: Brevo HTTP API / Resend HTTP API (works on Render free tier),
    # OR raw SMTP (for VPS hosts that allow outbound port 587/465)
    brevo_api_key: str = ""
    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    email_from: str = "Pano <login@pano.zm>"

    @property
    def effective_database_url(self) -> str:
        return normalize_asyncpg_url(self.database_url)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
