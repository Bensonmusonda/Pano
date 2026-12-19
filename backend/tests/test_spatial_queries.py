from datetime import UTC, datetime, timedelta
import time
import uuid

import httpx
import pytest
from sqlalchemy import text

from app.db import async_session_factory


@pytest.mark.asyncio
async def test_health_config_fuzzy_areas_and_venues(client: httpx.AsyncClient) -> None:
    h = await client.get("/api/v1/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"
    assert h.json()["db"] == "ok"

    cfg = await client.get("/api/v1/config")
    assert cfg.status_code == 200
    cfg_data = cfg.json()
    assert cfg_data["activeNiche"]["slug"] == "lusaka-makers-tech"
    assert len(cfg_data["tags"]) >= 8
    enabled_slugs = [n["slug"] for n in cfg_data["enabledNiches"]]
    assert "lusaka-makers-tech" in enabled_slugs
    assert "lusaka-weekend-markets" not in enabled_slugs

    # Typo-tolerant pg_trgm lookup: "kabuloga" -> "Kabulonga" (M1.3)
    areas = await client.get("/api/v1/areas", params={"q": "kabuloga"})
    assert areas.status_code == 200
    area_names = [a["name"] for a in areas.json()]
    assert "Kabulonga" in area_names

    # Venue lookup: "bongo" -> "BongoHive Consult" with landmarkHint (M1.3)
    venues = await client.get("/api/v1/venues", params={"q": "bongo"})
    assert venues.status_code == 200
    v_list = venues.json()
    assert any(v["name"] == "BongoHive Consult" and len(v["landmarkHint"]) > 5 for v in v_list)


@pytest.mark.asyncio
async def test_events_landmark_search_past_cutoff_and_50k_postgis_benchmark(
    client: httpx.AsyncClient,
) -> None:
    email = f"spatial-{uuid.uuid4().hex[:8]}@pano.zm"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "spatialpassword", "displayName": "Spatial Host"},
    )
    assert reg.status_code == 200
    organizer_id = reg.json()["user"]["id"]

    now = datetime.now(UTC)
    create_future = await client.post(
        "/api/v1/events",
        json={
            "title": "EastPark Hardware Meetup",
            "description": "Open electronics & soldering night in Mass Media.",
            "startsAt": (now + timedelta(hours=12)).isoformat(),
            "endsAt": (now + timedelta(hours=15)).isoformat(),
            "location": {"lat": -15.3961, "lng": 28.3227},
            "venueName": "EastPark Mall Piazza",
            "areaName": "Mass Media",
            "landmarkHint": "Directly opposite Manda Hill pedestrian turnoff along Great East Rd",
            "tagSlugs": ["tech-meetup", "workshop"],
            "posterTone": "eucalyptus",
        },
    )
    assert create_future.status_code == 201, create_future.text
    future_id = create_future.json()["id"]

    create_past = await client.post(
        "/api/v1/events",
        json={
            "title": "Last Week Past Workshop",
            "description": "Historical gathering that already ended.",
            "startsAt": (now - timedelta(days=5)).isoformat(),
            "endsAt": (now - timedelta(days=5) + timedelta(hours=2)).isoformat(),
            "location": {"lat": -15.4086, "lng": 28.2827},
            "venueName": "Levy Junction Atrium",
            "areaName": "CBD",
            "landmarkHint": "Corner of Church Rd & Kabelenga Rd",
            "tagSlugs": ["workshop"],
        },
    )
    assert create_past.status_code == 201
    past_id = create_past.json()["id"]

    # Landmark search "opposite Manda Hill" matches future event
    q_res = await client.get("/api/v1/events", params={"q": "opposite Manda Hill"})
    assert q_res.status_code == 200
    q_ids = [e["id"] for e in q_res.json()["items"]]
    assert future_id in q_ids
    assert past_id not in q_ids

    # includePast=true includes past event
    past_res = await client.get("/api/v1/events", params={"includePast": "true", "limit": 200})
    assert past_res.status_code == 200
    assert past_id in [e["id"] for e in past_res.json()["items"]]

    # Proximity radiusKm + distanceKm calculation
    rad_res = await client.get(
        "/api/v1/events",
        params={"lat": -15.3955, "lng": 28.3212, "radiusKm": 2.0},
    )
    assert rad_res.status_code == 200
    matched = next(e for e in rad_res.json()["items"] if e["id"] == future_id)
    assert matched["distanceKm"] is not None and matched["distanceKm"] < 1.0

    # M1.6 / SRS §6.1: 50,000 synthetic Lusaka points PostGIS bbox benchmark (< 500 ms)
    marker_note = f"bench-50k-{uuid.uuid4().hex}"
    async with async_session_factory() as db:
        niche_id = (
            await db.execute(text("SELECT id FROM niches WHERE slug = 'lusaka-makers-tech'"))
        ).scalar_one()

        # Disable search_vector trigger purely during synthetic bulk insert so setup runs in ~1s
        await db.execute(text("ALTER TABLE events DISABLE TRIGGER trg_events_search_vector"))
        try:
            await db.execute(
                text(
                    """
                    INSERT INTO events (
                        organizer_id, niche_id, title, description,
                        starts_at, ends_at, location, approx_location,
                        custom_venue_name, landmark_hint, poster_tone,
                        status, source, seeded_source_note
                    )
                    SELECT
                        CAST(:org_id AS uuid),
                        CAST(:niche_id AS uuid),
                        'Synthetic Lusaka Event ' || g,
                        'Benchmark synthetic event across Lusaka metro grid.',
                        now() + interval '1 day',
                        now() + interval '1 day 2 hours',
                        ST_SetSRID(
                            ST_MakePoint(
                                28.08 + ((g * 37) % 5000) / 10000.0,
                                -15.62 + ((g * 53) % 4000) / 10000.0
                            ),
                            4326
                        )::geography,
                        ST_SetSRID(
                            ST_MakePoint(
                                28.08 + ((g * 37) % 5000) / 10000.0,
                                -15.62 + ((g * 53) % 4000) / 10000.0
                            ),
                            4326
                        )::geography,
                        'Lusaka Grid Venue',
                        'Near Great East Rd milestone ' || (g % 200),
                        'eucalyptus',
                        'published',
                        'admin_seeded',
                        :marker
                    FROM generate_series(1, 50000) AS g
                    """
                ),
                {"org_id": organizer_id, "niche_id": str(niche_id), "marker": marker_note},
            )
        finally:
            await db.execute(text("ALTER TABLE events ENABLE TRIGGER trg_events_search_vector"))
        await db.commit()
        await db.execute(text("ANALYZE events"))
        await db.commit()

    try:
        # Warm connection pool once, then time viewport bbox query
        await client.get("/api/v1/health")
        t0 = time.perf_counter()
        bbox_resp = await client.get(
            "/api/v1/events",
            params={"bbox": "28.29,-15.42,28.33,-15.39", "limit": 50},
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        assert bbox_resp.status_code == 200
        assert len(bbox_resp.json()["items"]) == 50
        assert bbox_resp.json()["totalCount"] > 50
        assert elapsed_ms < 500.0, f"50k PostGIS bbox took {elapsed_ms:.1f} ms (budget < 500 ms)"
    finally:
        async with async_session_factory() as db:
            await db.execute(
                text("DELETE FROM events WHERE seeded_source_note = :marker"),
                {"marker": marker_note},
            )
            await db.commit()
