from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.errors import register_exception_handlers
from app.routers import (
    admin,
    auth,
    events,
    media,
    safety,
    system,
    tiles,
    users,
    venues,
    wishes,
)


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="Pano API — Local Events Map Platform (Lusaka)",
        version="0.1.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["Content-Range", "Content-Length", "Accept-Ranges", "ETag"],
    )

    register_exception_handlers(app)

    # Media & PMTiles range server (local disk or Private Backblaze/S3 proxy)
    backend_kind = settings.storage_backend.lower()
    has_public_cdn = bool(settings.s3_public_base_url or settings.r2_public_base_url)
    if backend_kind in ("s3", "r2") and not has_public_cdn:
        app.include_router(tiles.media_proxy_router)
    else:
        media_root = Path(settings.local_storage_root).resolve() / "media"
        media_root.mkdir(parents=True, exist_ok=True)
        app.mount("/media", StaticFiles(directory=str(media_root)), name="media")
    app.include_router(tiles.router)

    @app.get("/", include_in_schema=False)
    async def root_status() -> dict[str, str]:
        return {"status": "ok", "service": "pano-api"}

    # REST API v1
    api_prefix = "/api/v1"
    app.include_router(system.router, prefix=api_prefix)
    app.include_router(auth.router, prefix=api_prefix)
    app.include_router(users.router, prefix=api_prefix)
    app.include_router(media.router, prefix=api_prefix)
    app.include_router(venues.router, prefix=api_prefix)
    app.include_router(events.router, prefix=api_prefix)
    app.include_router(safety.router, prefix=api_prefix)
    app.include_router(admin.router, prefix=api_prefix)
    app.include_router(wishes.router, prefix=api_prefix)

    return app


app = create_app()
