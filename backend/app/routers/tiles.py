import os
from pathlib import Path
import re

from fastapi import APIRouter, Request, Response
from fastapi.responses import StreamingResponse

from app.config import get_settings
from app.errors import AppError
from app.services.storage import S3StorageBackend, get_storage_backend

router = APIRouter(tags=["Tiles"])
media_proxy_router = APIRouter(tags=["Media"])

_RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
_EXPOSE_HEADERS = "Content-Range, Content-Length, Accept-Ranges, ETag"


def _resolve_tile_file(filename: str) -> Path | None:
    if not filename.endswith(".pmtiles") or "/" in filename or "\\" in filename or ".." in filename:
        raise AppError("Invalid tile archive name.", status_code=400, code="INVALID_FILENAME")
    tiles_dir = (Path(get_settings().local_storage_root).resolve() / "tiles").resolve()
    target = (tiles_dir / filename).resolve()
    if str(target).startswith(str(tiles_dir)) and target.is_file():
        return target
    return None


def _iter_file_slice(path: Path, start: int, length: int, chunk_size: int = 65536):
    with path.open("rb") as fh:
        fh.seek(start)
        remaining = length
        while remaining > 0:
            chunk = fh.read(min(chunk_size, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def _parse_byte_range(range_header: str, total_size: int) -> tuple[int, int] | None:
    if total_size <= 0:
        return None
    match = _RANGE_RE.match(range_header.strip())
    if not match:
        return None
    start_s, end_s = match.groups()
    if start_s == "" and end_s == "":
        return None
    if start_s == "":
        suffix_len = int(end_s)
        if suffix_len <= 0:
            return None
        start = max(0, total_size - suffix_len)
        end = total_size - 1
    else:
        start = int(start_s)
        end = int(end_s) if end_s != "" else total_size - 1
    if start >= total_size or start > end:
        return None
    return start, min(end, total_size - 1)


@router.api_route("/tiles/{filename}", methods=["GET", "HEAD"])
async def serve_pmtiles_range(filename: str, request: Request) -> Response:
    path = _resolve_tile_file(filename)
    if path is None:
        storage = get_storage_backend()
        if isinstance(storage, S3StorageBackend):
            return await _serve_s3_tile(storage, f"tiles/{filename}", request)
        raise AppError("Tile archive not found.", status_code=404, code="NOT_FOUND")

    stat = os.stat(path)
    total_size = stat.st_size
    etag = f'"{int(stat.st_mtime)}-{total_size}"'

    base_headers = {
        "Accept-Ranges": "bytes",
        "ETag": etag,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Expose-Headers": _EXPOSE_HEADERS,
    }

    range_header = request.headers.get("range")
    if not range_header:
        base_headers["Content-Length"] = str(total_size)
        if request.method == "HEAD":
            return Response(status_code=200, headers=base_headers, media_type="application/vnd.pmtiles")
        return StreamingResponse(
            _iter_file_slice(path, 0, total_size),
            status_code=200,
            headers=base_headers,
            media_type="application/vnd.pmtiles",
        )

    parsed_range = _parse_byte_range(range_header, total_size)
    if parsed_range is None:
        return Response(
            status_code=416,
            headers={**base_headers, "Content-Range": f"bytes */{total_size}"},
        )

    start, end = parsed_range
    content_length = end - start + 1
    headers = {
        **base_headers,
        "Content-Range": f"bytes {start}-{end}/{total_size}",
        "Content-Length": str(content_length),
    }

    if request.method == "HEAD":
        return Response(status_code=206, headers=headers, media_type="application/vnd.pmtiles")

    return StreamingResponse(
        _iter_file_slice(path, start, content_length),
        status_code=206,
        headers=headers,
        media_type="application/vnd.pmtiles",
    )


async def _serve_s3_tile(
    storage: S3StorageBackend,
    key: str,
    request: Request,
) -> Response:
    range_header = request.headers.get("range")
    base_headers = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Expose-Headers": _EXPOSE_HEADERS,
    }

    if request.method == "HEAD":
        meta = await storage.head_object(key)
        total_size = int(meta.get("ContentLength", 0))
        if meta.get("ETag"):
            base_headers["ETag"] = str(meta["ETag"])
        if not range_header:
            headers = {**base_headers, "Content-Length": str(total_size)}
            return Response(status_code=200, headers=headers, media_type="application/vnd.pmtiles")
        parsed_range = _parse_byte_range(range_header, total_size)
        if parsed_range is None:
            return Response(
                status_code=416,
                headers={**base_headers, "Content-Range": f"bytes */{total_size}"},
            )
        start, end = parsed_range
        headers = {
            **base_headers,
            "Content-Range": f"bytes {start}-{end}/{total_size}",
            "Content-Length": str(end - start + 1),
        }
        return Response(status_code=206, headers=headers, media_type="application/vnd.pmtiles")

    obj = await storage.open_object_stream(key, range_header=range_header)
    headers = dict(base_headers)
    if obj.get("content_length") is not None:
        headers["Content-Length"] = str(obj["content_length"])
    if obj.get("etag"):
        headers["ETag"] = str(obj["etag"])
    if obj.get("content_range"):
        headers["Content-Range"] = str(obj["content_range"])
        status_code = 206
    else:
        status_code = 200

    return StreamingResponse(
        obj["stream"],
        status_code=status_code,
        headers=headers,
        media_type="application/vnd.pmtiles",
    )


@media_proxy_router.api_route("/media/{object_key:path}", methods=["GET", "HEAD"])
async def serve_private_s3_media(object_key: str, request: Request) -> Response:
    clean_key = object_key.lstrip("/")
    if not clean_key or ".." in clean_key or "\\" in clean_key:
        raise AppError("Invalid media path.", status_code=400, code="INVALID_MEDIA_PATH")

    storage = get_storage_backend()
    if not isinstance(storage, S3StorageBackend):
        raise AppError("Media file not found.", status_code=404, code="NOT_FOUND")

    if request.method == "HEAD":
        meta = await storage.head_object(clean_key)
        headers = {
            "Content-Length": str(meta.get("ContentLength", 0)),
            "Cache-Control": "public, max-age=31536000, immutable",
        }
        if meta.get("ETag"):
            headers["ETag"] = str(meta["ETag"])
        return Response(
            status_code=200,
            headers=headers,
            media_type=meta.get("ContentType") or "application/octet-stream",
        )

    obj = await storage.open_object_stream(clean_key)
    headers = {
        "Cache-Control": "public, max-age=31536000, immutable",
    }
    if obj.get("content_length") is not None:
        headers["Content-Length"] = str(obj["content_length"])
    if obj.get("etag"):
        headers["ETag"] = str(obj["etag"])

    return StreamingResponse(
        obj["stream"],
        status_code=200,
        headers=headers,
        media_type=obj["content_type"],
    )
