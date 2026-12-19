from pathlib import Path

import httpx
import pytest

from app.config import get_settings


@pytest.mark.asyncio
async def test_lusaka_pmtiles_http_range_requests(client: httpx.AsyncClient) -> None:
    tiles_path = Path(get_settings().local_storage_root).resolve() / "tiles" / "lusaka.pmtiles"
    assert tiles_path.is_file(), f"Expected extracted Lusaka PMTiles at {tiles_path}"
    assert tiles_path.stat().st_size < 20 * 1024 * 1024, "lusaka.pmtiles must be under 20 MB"

    resp = await client.get(
        "/tiles/lusaka.pmtiles",
        headers={"Range": "bytes=0-511"},
    )
    assert resp.status_code == 206
    assert resp.headers.get("accept-ranges") == "bytes"
    assert resp.headers.get("content-range", "").startswith("bytes 0-511/")
    assert int(resp.headers["content-length"]) == 512
    assert len(resp.content) == 512
    # PMTiles v3 magic bytes start with ASCII "PMTiles"
    assert resp.content[:7] == b"PMTiles"

    head_resp = await client.head(
        "/tiles/lusaka.pmtiles",
        headers={"Range": "bytes=0-127"},
    )
    assert head_resp.status_code == 206
    assert head_resp.headers.get("content-length") == "128"

    invalid_resp = await client.get(
        "/tiles/lusaka.pmtiles",
        headers={"Range": "bytes=999999999-9999999999"},
    )
    assert invalid_resp.status_code == 416
