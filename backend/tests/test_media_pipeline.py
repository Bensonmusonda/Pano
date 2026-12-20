import io
from pathlib import Path
import uuid

import httpx
from PIL import Image
import pytest

from app.config import get_settings


def _make_jpeg_with_gps_exif(width: int = 1800, height: int = 1350) -> bytes:
    img = Image.new("RGB", (width, height), color=(245, 198, 42))
    exif = Image.Exif()
    # 0x010E = ImageDescription, 0x0112 = Orientation, 0x8825 = GPSInfo IFD pointer
    exif[0x010E] = "Sensitive camera description Lusaka home"
    exif[0x0112] = 6  # Rotated 90 CW to test exif_transpose
    exif[0x8825] = {
        1: "S",
        2: (15.0, 25.0, 12.0),
        3: "E",
        4: (28.0, 17.0, 45.0),
    }
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92, exif=exif.tobytes())
    raw = buf.getvalue()
    assert b"Sensitive camera description" in raw
    return raw


async def _register_temp_user(client: httpx.AsyncClient) -> None:
    email = f"uploader-{uuid.uuid4().hex[:8]}@pano.zm"
    res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "PanoTest123", "displayName": "Media Tester"},
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_media_upload_strips_exif_and_encodes_webp(client: httpx.AsyncClient) -> None:
    await _register_temp_user(client)

    jpeg_bytes = _make_jpeg_with_gps_exif()
    resp = await client.post(
        "/api/v1/uploads/media",
        files={"file": ("flyer.jpg", jpeg_bytes, "image/jpeg")},
        data={"purpose": "flyer"},
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["mimeType"] == "image/webp"
    assert body["sizeBytes"] <= 180 * 1024
    # exif_transpose rotated 1800x1350 (orientation=6) -> portrait <= 1200 max edge (900x1200)
    assert body["width"] == 900
    assert body["height"] == 1200
    assert body.get("thumbUrl")
    assert body["thumbUrl"] != body["url"]

    rel_path = body["url"].split("/media/", 1)[1]
    stored_file = Path(get_settings().local_storage_root).resolve() / "media" / rel_path
    assert stored_file.is_file()
    webp_bytes = stored_file.read_bytes()

    assert b"Sensitive camera description" not in webp_bytes
    assert b"Exif" not in webp_bytes
    with Image.open(io.BytesIO(webp_bytes)) as out_img:
        assert out_img.format == "WEBP"
        assert len(out_img.getexif()) == 0

    thumb_rel = body["thumbUrl"].split("/media/", 1)[1]
    thumb_file = Path(get_settings().local_storage_root).resolve() / "media" / thumb_rel
    assert thumb_file.is_file()
    with Image.open(io.BytesIO(thumb_file.read_bytes())) as thumb_img:
        assert thumb_img.format == "WEBP"
        assert max(thumb_img.size) <= 480

    # Event created with flyerUrl resolves and returns the 480px thumbUrl
    from datetime import UTC, datetime, timedelta

    now = datetime.now(UTC)
    evt_res = await client.post(
        "/api/v1/events",
        json={
            "title": "Thumb Test Lusaka Showcase",
            "description": "Testing separate 480px card thumbnail persistence.",
            "startsAt": (now + timedelta(days=1)).isoformat(),
            "endsAt": (now + timedelta(days=1, hours=2)).isoformat(),
            "location": {"lat": -15.4052, "lng": 28.3036},
            "venueName": "Rhodes Park Hub",
            "areaName": "Rhodes Park",
            "landmarkHint": "Near Addis Ababa roundabout",
            "tagSlugs": [],
            "flyerUrl": body["url"],
        },
    )
    assert evt_res.status_code == 201, evt_res.text
    assert evt_res.json()["flyerUrl"] == body["url"]
    assert evt_res.json()["thumbUrl"] == body["thumbUrl"]


@pytest.mark.asyncio
async def test_media_rejects_svg_and_disguised_html(client: httpx.AsyncClient) -> None:
    await _register_temp_user(client)

    svg_payload = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    r_svg = await client.post(
        "/api/v1/uploads/media",
        files={"file": ("vector.jpg", svg_payload, "image/jpeg")},
        data={"purpose": "flyer"},
    )
    assert r_svg.status_code == 400

    html_payload = b"<!DOCTYPE html><html><body>not an image</body></html>"
    r_html = await client.post(
        "/api/v1/uploads/media",
        files={"file": ("page.png", html_payload, "image/png")},
        data={"purpose": "avatar"},
    )
    assert r_html.status_code == 400
