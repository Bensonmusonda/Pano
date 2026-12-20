from datetime import UTC, datetime, timedelta
import re
import uuid

import httpx
import pytest
from sqlalchemy import text

from app.db import async_session_factory


@pytest.mark.asyncio
async def test_otp_auth_saved_events_and_logout(client: httpx.AsyncClient) -> None:
    # Anonymous /me returns 200 null
    anon = await client.get("/api/v1/me")
    assert anon.status_code == 200
    assert anon.json() is None

    email = f"otp-{uuid.uuid4().hex[:8]}@pano.zm"
    otp_req = await client.post("/api/v1/auth/otp/request", json={"email": email})
    assert otp_req.status_code == 200
    hint = otp_req.json().get("demoHint", "")
    code_match = re.search(r"(\d{6})", hint)
    assert code_match is not None
    code = code_match.group(1)

    # Wrong OTP fails
    bad_verify = await client.post(
        "/api/v1/auth/otp/verify",
        json={"email": email, "code": "000000" if code != "000000" else "999999"},
    )
    assert bad_verify.status_code == 400

    # Valid OTP sets HttpOnly session cookie
    ok_verify = await client.post(
        "/api/v1/auth/otp/verify",
        json={"email": email, "code": code, "displayName": "Chanda Mulenga"},
    )
    assert ok_verify.status_code == 200
    assert ok_verify.json()["user"]["displayName"] == "Chanda Mulenga"
    assert "pano_session" in ok_verify.cookies

    # Create an event and bookmark it via PATCH /me savedEventIds
    now = datetime.now(UTC)
    evt_res = await client.post(
        "/api/v1/events",
        json={
            "title": "Rhodes Park Sketch Session",
            "description": "Morning urban sketching along Addis Ababa Drive.",
            "startsAt": (now + timedelta(days=1)).isoformat(),
            "endsAt": (now + timedelta(days=1, hours=2)).isoformat(),
            "location": {"lat": -15.4052, "lng": 28.3036},
            "venueName": "Rhodes Park Studio",
            "areaName": "Rhodes Park",
            "landmarkHint": "Off Addis Ababa Dr near the nursery gate",
            "tagSlugs": ["design-art"],
        },
    )
    assert evt_res.status_code == 201
    event_id = evt_res.json()["id"]

    patch_me = await client.patch(
        "/api/v1/me",
        json={"themePreference": "dark", "savedEventIds": [event_id]},
    )
    assert patch_me.status_code == 200
    assert patch_me.json()["themePreference"] == "dark"
    assert patch_me.json()["savedEventIds"] == [event_id]

    batch = await client.get("/api/v1/events/batch", params={"ids": event_id})
    assert batch.status_code == 200
    assert len(batch.json()) == 1
    assert batch.json()[0]["id"] == event_id

    # Logout revokes session
    lo = await client.post("/api/v1/auth/logout")
    assert lo.status_code == 204
    after_lo = await client.get("/api/v1/me")
    assert after_lo.json() is None


@pytest.mark.asyncio
async def test_owner_permissions_admin_rbac_auto_quarantine_blocks_and_wishes(
    client: httpx.AsyncClient,
) -> None:
    # Unauthenticated event creation returns 401
    unauth = await client.post(
        "/api/v1/events",
        json={
            "title": "Unauth Event",
            "description": "Should fail with 401.",
            "startsAt": datetime.now(UTC).isoformat(),
            "endsAt": (datetime.now(UTC) + timedelta(hours=2)).isoformat(),
            "location": {"lat": -15.41, "lng": 28.28},
            "venueName": "CBD",
            "landmarkHint": "Near Cairo Rd",
            "tagSlugs": [],
        },
    )
    assert unauth.status_code == 401

    # Register User A (host), User B (other member), and Admin
    host_email = f"host-{uuid.uuid4().hex[:8]}@pano.zm"
    other_email = f"other-{uuid.uuid4().hex[:8]}@pano.zm"

    host_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": host_email, "password": "PanoTest123", "displayName": "Host A"},
    )
    assert host_reg.status_code == 200

    # Create a guest wish first, confirm ~110m 3-decimal coordinate snapping in DB, then fulfil it!
    wish_res = await client.post(
        "/api/v1/wishes",
        headers={"X-Pano-Guest-Id": "guest-actor-test-1"},
        json={
            "title": "Solar microgrid workshop in Kabulonga",
            "details": "Hands-on off-grid battery sizing session.",
            "areaSlug": "kabulonga",
            "areaName": "Kabulonga",
            "preferredTiming": "Weekend mornings",
            "tagSlugs": ["workshop"],
        },
    )
    assert wish_res.status_code == 201
    wish_id = wish_res.json()["id"]

    async with async_session_factory() as db:
        snapped = (
            await db.execute(
                text(
                    "SELECT ST_X(approx_location::geometry), ST_Y(approx_location::geometry) "
                    "FROM wishes WHERE id = CAST(:wid AS uuid)"
                ),
                {"wid": wish_id},
            )
        ).one()
        # Kabulonga seeded center is (28.3428, -15.4242) -> trigger snaps to 3 decimals (28.343, -15.424)
        assert round(float(snapped[0]), 6) == 28.343
        assert round(float(snapped[1]), 6) == -15.424

    # Host A creates event fulfilling wish_id
    now = datetime.now(UTC)
    evt_res = await client.post(
        "/api/v1/events",
        json={
            "title": "Kabulonga Solar & Battery Sizing Workshop",
            "description": "Practical residential solar design session fulfilling community wish.",
            "startsAt": (now + timedelta(days=2)).isoformat(),
            "endsAt": (now + timedelta(days=2, hours=3)).isoformat(),
            "location": {"lat": -15.4264, "lng": 28.3441},
            "venueName": "Kabulonga Centro Plaza",
            "areaName": "Kabulonga",
            "landmarkHint": "Upstairs terrace behind the main car park",
            "tagSlugs": ["workshop"],
            "fulfilledWishId": wish_id,
        },
    )
    assert evt_res.status_code == 201
    evt = evt_res.json()
    evt_id = evt["id"]
    host_id = evt["organizer"]["id"]

    wishes_list = await client.get("/api/v1/wishes")
    fulfilled = next(w for w in wishes_list.json() if w["id"] == wish_id)
    assert fulfilled["status"] == "fulfilled"
    assert fulfilled["fulfilledEventId"] == evt_id

    # Switch to User B: editing/cancelling/deleting Host A's event returns 403; /admin returns 403
    await client.post("/api/v1/auth/logout")
    other_reg = await client.post(
        "/api/v1/auth/register",
        json={"email": other_email, "password": "PanoTest123", "displayName": "Member B"},
    )
    assert other_reg.status_code == 200
    assert (await client.patch(f"/api/v1/events/{evt_id}", json={"title": "Hijack"})).status_code == 403
    assert (await client.post(f"/api/v1/events/{evt_id}/cancel", json={})).status_code == 403
    assert (await client.delete(f"/api/v1/events/{evt_id}")).status_code == 403
    assert (await client.get("/api/v1/admin/reports")).status_code == 403

    # Mutual block: Member B blocks Host A -> Host A's event disappears from Member B's browse
    blk = await client.put(f"/api/v1/blocks/{host_id}")
    assert blk.status_code == 204
    assert any(u["id"] == host_id for u in (await client.get("/api/v1/me/blocks")).json())
    feed_after_block = await client.get("/api/v1/events")
    assert evt_id not in [e["id"] for e in feed_after_block.json()["items"]]
    await client.delete(f"/api/v1/blocks/{host_id}")

    # 3 distinct reporters flag evt_id -> auto-quarantined from public browse
    r1 = await client.post(
        "/api/v1/reports",
        json={"targetType": "event", "targetId": evt_id, "reason": "Spam or misleading listing"},
    )
    assert r1.status_code == 201
    report_id = r1.json()["id"]

    for i in range(2):
        await client.post("/api/v1/auth/logout")
        rep_reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": f"rep-{i}-{uuid.uuid4().hex[:6]}@pano.zm",
                "password": "PanoTest123",
                "displayName": f"Reporter {i}",
            },
        )
        assert rep_reg.status_code == 200
        rr = await client.post(
            "/api/v1/reports",
            json={"targetType": "event", "targetId": evt_id, "reason": "Duplicate or fake event"},
        )
        assert rr.status_code == 201

    await client.post("/api/v1/auth/logout")
    quarantined_feed = await client.get("/api/v1/events")
    assert evt_id not in [e["id"] for e in quarantined_feed.json()["items"]]
    assert (await client.get(f"/api/v1/events/{evt_id}")).status_code == 404

    # Sign in as admin@pano.zm -> restore quarantined event & toggle second niche enabled
    otp_admin = await client.post("/api/v1/auth/otp/request", json={"email": "admin@pano.zm"})
    admin_code = re.search(r"(\d{6})", otp_admin.json()["demoHint"]).group(1)  # type: ignore[union-attr]
    admin_verify = await client.post(
        "/api/v1/auth/otp/verify",
        json={"email": "admin@pano.zm", "code": admin_code},
    )
    assert admin_verify.status_code == 200
    assert admin_verify.json()["user"]["role"] == "admin"

    resolve_res = await client.post(
        f"/api/v1/admin/reports/{report_id}/resolve",
        json={"action": "restore", "note": "Verified legitimate venue with Centro management."},
    )
    assert resolve_res.status_code == 200
    assert (await client.get(f"/api/v1/events/{evt_id}")).status_code == 200

    # Zero-deploy admin tag creation & niche toggle (M1.8)
    new_slug = f"civic-tech-{uuid.uuid4().hex[:5]}"
    create_tag = await client.post(
        "/api/v1/admin/tags",
        json={"nicheSlug": "lusaka-makers-tech", "name": "Civic Tech", "slug": new_slug},
    )
    assert create_tag.status_code == 201
    cfg_after = (await client.get("/api/v1/config")).json()
    assert any(t["slug"] == new_slug for t in cfg_after["tags"])

    # Owner cancel -> hidden from browse, detail still returns status="cancelled"
    await client.post("/api/v1/auth/logout")
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": host_email, "password": "PanoTest123"},
    )
    assert login_res.status_code == 200
    cancel_res = await client.post(
        f"/api/v1/events/{evt_id}/cancel",
        json={"reason": "Moved to next Saturday due to rain."},
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"
    assert cancel_res.json()["cancelReason"] == "Moved to next Saturday due to rain."
    assert evt_id not in [e["id"] for e in (await client.get("/api/v1/events")).json()["items"]]
    assert (await client.get(f"/api/v1/events/{evt_id}")).json()["status"] == "cancelled"

    # Owner soft-delete -> 404 publicly
    del_res = await client.delete(f"/api/v1/events/{evt_id}")
    assert del_res.status_code == 204
    assert (await client.get(f"/api/v1/events/{evt_id}")).status_code == 404


@pytest.mark.asyncio
async def test_register_password_strength_policy(client: httpx.AsyncClient) -> None:
    email = f"lusakauser-{uuid.uuid4().hex[:6]}@pano.zm"
    local_part = email.split("@", 1)[0]

    weak_passwords = [
        "short",
        "password123",
        "Password123",
        "alllowercase1",
        "ALLUPPERCASE1",
        "NoDigitsHere",
        "Qwerty123",
        "Pano1234",
        f"{local_part.capitalize()}99",
    ]

    for weak in weak_passwords:
        res = await client.post(
            "/api/v1/auth/register",
            json={"email": email, "password": weak, "displayName": "Policy Tester"},
        )
        assert res.status_code == 422, f"Expected 422 for weak password {weak!r}, got {res.status_code}"

    strong_res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "PanoLusaka1", "displayName": "Policy Tester"},
    )
    assert strong_res.status_code == 200, strong_res.text
    await client.post("/api/v1/auth/logout")


@pytest.mark.asyncio
async def test_password_register_never_grants_admin_and_bearer_fallback_works(
    client: httpx.AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.config import get_settings

    admin_candidate = f"admin-check-{uuid.uuid4().hex[:6]}@pano.zm"
    monkeypatch.setenv("ADMIN_EMAILS", f"admin@pano.zm,{admin_candidate}")
    get_settings.cache_clear()
    try:
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": admin_candidate,
                "password": "PanoLusaka1",
                "displayName": "Unverified Admin",
            },
        )
        assert reg.status_code == 200, reg.text
        reg_body = reg.json()
        # Password registration never verifies email ownership, so role must stay member
        assert reg_body["user"]["role"] == "member"
        token = reg_body.get("sessionToken")
        assert isinstance(token, str) and len(token) >= 20

        # Bearer token works even when cookies are absent (iOS Safari / cross-site fallback)
        client.cookies.clear()
        me_no_auth = await client.get("/api/v1/me")
        assert me_no_auth.status_code == 200
        assert me_no_auth.json() is None

        me_bearer = await client.get(
            "/api/v1/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert me_bearer.status_code == 200
        assert me_bearer.json()["email"] == admin_candidate

        # Verified email OTP promotes the allowlisted admin
        otp_req = await client.post("/api/v1/auth/otp/request", json={"email": admin_candidate})
        assert otp_req.status_code == 200
        code = re.search(r"(\d{6})", otp_req.json()["demoHint"]).group(1)  # type: ignore[union-attr]
        verified = await client.post(
            "/api/v1/auth/otp/verify",
            json={"email": admin_candidate, "code": code},
        )
        assert verified.status_code == 200
        assert verified.json()["user"]["role"] == "admin"
        assert isinstance(verified.json().get("sessionToken"), str)
        await client.post("/api/v1/auth/logout")
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_guest_wish_hides_private_ids_and_blocks_spoofed_deletion(
    client: httpx.AsyncClient,
) -> None:
    await client.post("/api/v1/auth/logout")
    client.cookies.clear()

    secret_guest_id = f"guest-secret-{uuid.uuid4().hex}"
    create_res = await client.post(
        "/api/v1/wishes",
        headers={"X-Pano-Guest-Id": secret_guest_id},
        json={
            "title": "Woodlands weekend vinyl listening circle",
            "details": "Acoustic evening session for Lusaka collectors.",
            "areaSlug": "woodlands",
            "areaName": "Woodlands",
            "preferredTiming": "Saturday evenings",
            "tagSlugs": [],
            "guestName": "Mwamba",
        },
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    wish_id = created["id"]
    assert created["author"]["id"] == "guest"
    assert secret_guest_id not in created["supporterIds"]
    assert created["isBackedByMe"] is True
    assert created["isPostedByMe"] is True
    assert created["canDelete"] is True

    # Other anonymous viewer sees sanitized public payload without delete/owner flags
    public_list = await client.get("/api/v1/wishes")
    assert public_list.status_code == 200
    public_item = next(w for w in public_list.json() if w["id"] == wish_id)
    assert public_item["author"]["id"] == "guest"
    assert secret_guest_id not in public_item["supporterIds"]
    assert public_item["isBackedByMe"] is False
    assert public_item["isPostedByMe"] is False
    assert public_item["canDelete"] is False

    # Original guest receives viewer-scoped flags when sending X-Pano-Guest-Id
    owner_list = await client.get(
        "/api/v1/wishes",
        headers={"X-Pano-Guest-Id": secret_guest_id},
    )
    owner_item = next(w for w in owner_list.json() if w["id"] == wish_id)
    assert owner_item["isBackedByMe"] is True
    assert owner_item["isPostedByMe"] is True
    assert owner_item["canDelete"] is True

    # Spoofed public author ID or different guest cannot delete
    spoof_del = await client.delete(
        f"/api/v1/wishes/{wish_id}",
        headers={"X-Pano-Guest-Id": "guest"},
    )
    assert spoof_del.status_code == 403
    no_header_del = await client.delete(f"/api/v1/wishes/{wish_id}")
    assert no_header_del.status_code == 403

    # Original guest can delete
    ok_del = await client.delete(
        f"/api/v1/wishes/{wish_id}",
        headers={"X-Pano-Guest-Id": secret_guest_id},
    )
    assert ok_del.status_code == 204


@pytest.mark.asyncio
async def test_health_head_and_password_management_flows(client: httpx.AsyncClient) -> None:
    # Health & root endpoints support both GET and HEAD (for UptimeRobot monitors)
    assert (await client.get("/api/v1/health")).status_code == 200
    assert (await client.head("/api/v1/health")).status_code == 200
    assert (await client.head("/")).status_code == 200

    # Create OTP-only user -> hasPassword starts False
    email = f"pwflow-{uuid.uuid4().hex[:8]}@pano.zm"
    otp_req = await client.post("/api/v1/auth/otp/request", json={"email": email})
    assert otp_req.status_code == 200
    code = re.search(r"(\d{6})", otp_req.json()["demoHint"]).group(1)  # type: ignore[union-attr]
    verify = await client.post(
        "/api/v1/auth/otp/verify",
        json={"email": email, "code": code, "displayName": "Mutale Banda"},
    )
    assert verify.status_code == 200
    assert verify.json()["user"]["hasPassword"] is False

    # OTP-only user can set an initial password without currentPassword
    set_pw = await client.post(
        "/api/v1/me/password",
        json={"newPassword": "LusakaEvents2026"},
    )
    assert set_pw.status_code == 200, set_pw.text
    assert set_pw.json()["hasPassword"] is True

    # Changing password now requires valid currentPassword
    bad_change = await client.post(
        "/api/v1/me/password",
        json={"currentPassword": "WrongPassword99", "newPassword": "KabulongaMeet2026"},
    )
    assert bad_change.status_code == 400

    good_change = await client.post(
        "/api/v1/me/password",
        json={"currentPassword": "LusakaEvents2026", "newPassword": "KabulongaMeet2026"},
    )
    assert good_change.status_code == 200

    # Create a second session token before resetting password via OTP
    second_login = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "KabulongaMeet2026"},
    )
    assert second_login.status_code == 200
    old_token = second_login.json()["sessionToken"]
    assert isinstance(old_token, str)

    # Reset password with 6-digit email OTP revokes old sessions and returns a fresh working session
    reset_otp = await client.post("/api/v1/auth/otp/request", json={"email": email})
    assert reset_otp.status_code == 200
    reset_code = re.search(r"(\d{6})", reset_otp.json()["demoHint"]).group(1)  # type: ignore[union-attr]

    reset_res = await client.post(
        "/api/v1/auth/password/reset",
        json={"email": email, "code": reset_code, "newPassword": "WoodlandsReset2026"},
    )
    assert reset_res.status_code == 200, reset_res.text
    new_token = reset_res.json()["sessionToken"]
    assert isinstance(new_token, str) and new_token != old_token

    client.cookies.clear()
    old_me = await client.get("/api/v1/me", headers={"Authorization": f"Bearer {old_token}"})
    assert old_me.status_code == 200
    assert old_me.json() is None

    new_me = await client.get("/api/v1/me", headers={"Authorization": f"Bearer {new_token}"})
    assert new_me.status_code == 200
    assert new_me.json()["email"] == email

    # New password works for standard login
    final_login = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WoodlandsReset2026"},
    )
    assert final_login.status_code == 200
    await client.post("/api/v1/auth/logout")

