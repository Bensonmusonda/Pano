from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    env: str = "development"
    database_url: str = "postgresql+asyncpg://pano:pano_dev_password@127.0.0.1:5433/pano"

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

    storage_backend: str = "local"  # "local" | "r2"
    local_storage_root: str = str(Path(__file__).resolve().parents[1] / "storage")

    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = "pano-media"
    r2_public_base_url: str = ""

    # Email OTP delivery: Resend API (custom domain) OR SMTP (works without custom domain)
    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    email_from: str = "Pano <login@pano.zm>"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
