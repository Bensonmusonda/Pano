import os
from pathlib import Path
import re

from fastapi import APIRouter, Request, Response
from fastapi.responses import StreamingResponse

from app.config import get_settings
from app.errors import AppError

router = APIRouter(tags=["Tiles"])

_RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
_EXPOSE_HEADERS = "Content-Range, Content-Length, Accept-Ranges, ETag"


def _resolve_tile_file(filename: str) -> Path:
    if not filename.endswith(".pmtiles") or "/" in filename or "\\" in filename or ".." in filename:
        raise AppError("Invalid tile archive name.", status_code=400, code="INVALID_FILENAME")
    tiles_dir = (Path(get_settings().local_storage_root).resolve() / "tiles").resolve()
    target = (tiles_dir / filename).resolve()
    if not str(target).startswith(str(tiles_dir)) or not target.is_file():
        raise AppError("Tile archive not found.", status_code=404, code="NOT_FOUND")
    return target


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


@router.api_route("/tiles/{filename}", methods=["GET", "HEAD"])
async def serve_pmtiles_range(filename: str, request: Request) -> Response:
    path = _resolve_tile_file(filename)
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

    match = _RANGE_RE.match(range_header.strip())
    if not match:
        return Response(
            status_code=416,
            headers={**base_headers, "Content-Range": f"bytes */{total_size}"},
        )

    start_s, end_s = match.groups()
    if start_s == "" and end_s == "":
        return Response(
            status_code=416,
            headers={**base_headers, "Content-Range": f"bytes */{total_size}"},
        )

    if start_s == "":
        suffix_len = int(end_s)
        start = max(0, total_size - suffix_len)
        end = total_size - 1
    else:
        start = int(start_s)
        end = int(end_s) if end_s != "" else total_size - 1

    if start >= total_size or start > end:
        return Response(
            status_code=416,
            headers={**base_headers, "Content-Range": f"bytes */{total_size}"},
        )

    end = min(end, total_size - 1)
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
