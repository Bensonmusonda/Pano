-- ============================================================================
-- Local Events Map Platform (working codename: Pano)
-- Database Schema: PostgreSQL 16 + PostGIS 3.4
-- Source of truth: SRS v0.1 + docs/system-design.md
--
-- Coordinate convention:
--   PostGIS ST_MakePoint(longitude, latitude) with SRID 4326.
--   All timestamps are TIMESTAMPTZ (UTC). Display timezone lives on `niches`.
--   Example Lusaka center: lng = 28.2833, lat = -15.4167
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Niches & Tags (Pure Data Configuration — Zero Hardcoded Niche Logic)
-- ----------------------------------------------------------------------------

CREATE TABLE niches (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                TEXT NOT NULL UNIQUE,
    name                TEXT NOT NULL,
    city_name           TEXT NOT NULL DEFAULT 'Lusaka',
    country_code        CHAR(2) NOT NULL DEFAULT 'ZM',
    default_timezone    TEXT NOT NULL DEFAULT 'Africa/Lusaka',
    hero_copy           TEXT NOT NULL,
    empty_state_copy    TEXT NOT NULL,
    -- Map framing stored in config so switching cities needs zero code changes
    default_center      geography(Point, 4326) NOT NULL,
    default_zoom        NUMERIC(4,2) NOT NULL DEFAULT 12.20
                        CHECK (default_zoom BETWEEN 3 AND 20),
    bbox_west           DOUBLE PRECISION NOT NULL DEFAULT 28.05,
    bbox_south          DOUBLE PRECISION NOT NULL DEFAULT -15.65,
    bbox_east           DOUBLE PRECISION NOT NULL DEFAULT 28.60,
    bbox_north          DOUBLE PRECISION NOT NULL DEFAULT -15.20,
    -- Default browse filters applied when landing on the home screen (FR-DIS-3)
    default_filter_config JSONB NOT NULL DEFAULT
        '{"datePreset":"upcoming","radiusKm":15,"defaultTagSlugs":[]}'::jsonb,
    wishes_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
    wish_ttl_days       INTEGER NOT NULL DEFAULT 30
                        CHECK (wish_ttl_days BETWEEN 7 AND 90),
    is_default          BOOLEAN NOT NULL DEFAULT FALSE,
    is_enabled          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- At most one active default niche
CREATE UNIQUE INDEX uq_niches_single_default
    ON niches (is_default)
    WHERE is_default = TRUE AND is_enabled = TRUE;

CREATE TABLE tags (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    niche_id            UUID NOT NULL REFERENCES niches(id) ON DELETE RESTRICT,
    name                TEXT NOT NULL,
    slug                TEXT NOT NULL,
    display_order       INTEGER NOT NULL DEFAULT 100,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    -- Supports M5 FR-TAG-3 (organizer-suggested tags awaiting admin approval)
    approval_status     TEXT NOT NULL DEFAULT 'approved'
                        CHECK (approval_status IN ('approved', 'pending', 'rejected')),
    suggested_by        UUID NULL, -- FK added after users table
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (niche_id, slug)
);

CREATE INDEX idx_tags_niche_active
    ON tags (niche_id, display_order)
    WHERE is_active = TRUE AND approval_status = 'approved';

-- ----------------------------------------------------------------------------
-- 2. Lusaka Areas Gazetteer (Zero-Cost Manual Area Search for FR-MAP-3)
-- ----------------------------------------------------------------------------

CREATE TABLE areas (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_name           TEXT NOT NULL DEFAULT 'Lusaka',
    name                TEXT NOT NULL,
    slug                TEXT NOT NULL UNIQUE,
    subtitle            TEXT NOT NULL DEFAULT '',
    aliases             TEXT[] NOT NULL DEFAULT '{}',
    center              geography(Point, 4326) NOT NULL,
    default_zoom        NUMERIC(4,2) NOT NULL DEFAULT 13.80,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_areas_center_gist ON areas USING GIST (center);
CREATE INDEX idx_areas_name_trgm ON areas USING GIN (name gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- 3. Users, Sessions & One-Time Codes
-- ----------------------------------------------------------------------------

CREATE TABLE users (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                   CITEXT UNIQUE,
    phone_e164              TEXT UNIQUE
                            CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
    password_hash           TEXT NULL, -- Argon2id hash; NULL for OTP-only/OAuth accounts
    email_verified_at       TIMESTAMPTZ NULL,
    phone_verified_at       TIMESTAMPTZ NULL,
    display_name            TEXT NOT NULL
                            CHECK (char_length(display_name) BETWEEN 2 AND 60),
    avatar_url              TEXT NULL,
    bio                     TEXT NULL
                            CHECK (bio IS NULL OR char_length(bio) <= 280),
    role                    TEXT NOT NULL DEFAULT 'member'
                            CHECK (role IN ('member', 'admin')),
    status                  TEXT NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'suspended', 'deleted')),
    is_verified_organizer   BOOLEAN NOT NULL DEFAULT FALSE, -- M3 FR-MOD-5
    theme_preference        TEXT NOT NULL DEFAULT 'system'
                            CHECK (theme_preference IN ('system', 'light', 'dark')),
    notification_prefs      JSONB NOT NULL DEFAULT
        '{"emailNewEvents":true,"emailWishFulfilled":true,"pushEnabled":false}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at              TIMESTAMPTZ NULL,
    CONSTRAINT chk_users_contact_present
        CHECK (status = 'deleted' OR email IS NOT NULL OR phone_e164 IS NOT NULL)
);

ALTER TABLE tags
    ADD CONSTRAINT fk_tags_suggested_by
    FOREIGN KEY (suggested_by) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE auth_sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash          TEXT NOT NULL UNIQUE, -- SHA-256 of opaque random cookie token
    user_agent          TEXT NULL,
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_auth_sessions_active
    ON auth_sessions (user_id, expires_at)
    WHERE revoked_at IS NULL;

CREATE TABLE auth_otp_codes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destination         TEXT NOT NULL, -- Normalized lowercase email or E.164 phone
    channel             TEXT NOT NULL DEFAULT 'email'
                        CHECK (channel IN ('email', 'sms', 'whatsapp')),
    purpose             TEXT NOT NULL DEFAULT 'login'
                        CHECK (purpose IN ('login', 'verify_email', 'reset_password')),
    code_hash           TEXT NOT NULL, -- SHA-256 of 6-digit OTP + server pepper
    attempts            INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    expires_at          TIMESTAMPTZ NOT NULL,
    consumed_at         TIMESTAMPTZ NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_auth_otp_lookup
    ON auth_otp_codes (destination, channel, created_at DESC)
    WHERE consumed_at IS NULL;

-- ----------------------------------------------------------------------------
-- 4. Media Uploads (WebP variants stored in Cloudflare R2)
-- ----------------------------------------------------------------------------

CREATE TABLE media_assets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose             TEXT NOT NULL CHECK (purpose IN ('flyer', 'event_cover', 'avatar')),
    cover_key           TEXT NOT NULL UNIQUE,
    thumb_key           TEXT NOT NULL UNIQUE,
    cover_url           TEXT NOT NULL,
    thumb_url           TEXT NOT NULL,
    mime_type           TEXT NOT NULL DEFAULT 'image/webp',
    width_px            INTEGER NOT NULL CHECK (width_px > 0),
    height_px           INTEGER NOT NULL CHECK (height_px > 0),
    size_bytes          INTEGER NOT NULL CHECK (size_bytes > 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_media_assets_owner ON media_assets (owner_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Venues (Pre-seeded in M1; Reusable Autocomplete & Merging in M3)
-- ----------------------------------------------------------------------------

CREATE TABLE venues (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                    TEXT NOT NULL
                            CHECK (char_length(name) BETWEEN 2 AND 100),
    area_id                 UUID NULL REFERENCES areas(id) ON DELETE SET NULL,
    location                geography(Point, 4326) NOT NULL,
    landmark_hint           TEXT NOT NULL DEFAULT '',
    created_by              UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    usage_count             INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
    is_seeded               BOOLEAN NOT NULL DEFAULT FALSE,
    status                  TEXT NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'merged', 'hidden')),
    merged_into_venue_id    UUID NULL REFERENCES venues(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (merged_into_venue_id IS NULL OR merged_into_venue_id <> id)
);

CREATE INDEX idx_venues_location_gist ON venues USING GIST (location);
CREATE INDEX idx_venues_name_trgm ON venues USING GIN (name gin_trgm_ops);
CREATE INDEX idx_venues_active_usage
    ON venues (usage_count DESC, name ASC)
    WHERE status = 'active';

-- ----------------------------------------------------------------------------
-- 6. Events, Event Tags, RSVPs & Saved Events
-- ----------------------------------------------------------------------------

CREATE TABLE events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organizer_id        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    niche_id            UUID NOT NULL REFERENCES niches(id) ON DELETE RESTRICT,
    venue_id            UUID NULL REFERENCES venues(id) ON DELETE SET NULL,
    area_id             UUID NULL REFERENCES areas(id) ON DELETE SET NULL,
    source_wish_id      UUID NULL, -- FK added after wishes table
    title               TEXT NOT NULL
                        CHECK (char_length(title) BETWEEN 3 AND 100),
    description         TEXT NOT NULL
                        CHECK (char_length(description) BETWEEN 10 AND 3000),
    starts_at           TIMESTAMPTZ NOT NULL,
    ends_at             TIMESTAMPTZ NOT NULL,
    -- Exact coordinate (NEVER returned publicly for private events)
    location            geography(Point, 4326) NOT NULL,
    -- Deterministic ~400m snapped coordinate computed on write for private events
    approx_location     geography(Point, 4326) NOT NULL,
    custom_venue_name   TEXT NULL
                        CHECK (custom_venue_name IS NULL OR char_length(custom_venue_name) <= 100),
    area_name_override  TEXT NULL
                        CHECK (area_name_override IS NULL OR char_length(area_name_override) <= 100),
    landmark_hint       TEXT NOT NULL
                        CHECK (char_length(landmark_hint) BETWEEN 3 AND 240),
    cover_media_id      UUID NULL REFERENCES media_assets(id) ON DELETE SET NULL,
    cover_url           TEXT NULL,
    thumb_url           TEXT NULL,
    poster_tone         TEXT NOT NULL DEFAULT 'eucalyptus'
                        CHECK (poster_tone IN ('eucalyptus', 'chalk', 'sand', 'slate', 'clay')),
    visibility          TEXT NOT NULL DEFAULT 'public'
                        CHECK (visibility IN ('public', 'private')),
    status              TEXT NOT NULL DEFAULT 'published'
                        CHECK (status IN ('published', 'cancelled', 'flagged_hidden', 'removed', 'deleted')),
    cancel_reason       TEXT NULL
                        CHECK (cancel_reason IS NULL OR char_length(cancel_reason) <= 300),
    source              TEXT NOT NULL DEFAULT 'user'
                        CHECK (source IN ('user', 'admin_seeded')),
    seeded_source_note  TEXT NULL, -- e.g. "Instagram @lusakadev" when admin-seeded
    recurrence_rule     TEXT NULL, -- M5 RFC 5545 RRULE subset (weekly, monthly)
    parent_event_id     UUID NULL REFERENCES events(id) ON DELETE SET NULL,
    going_count         INTEGER NOT NULL DEFAULT 0 CHECK (going_count >= 0),
    interested_count    INTEGER NOT NULL DEFAULT 0 CHECK (interested_count >= 0),
    search_vector       TSVECTOR,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ NULL,
    CONSTRAINT chk_events_time_order CHECK (ends_at > starts_at)
);

CREATE INDEX idx_events_location_gist
    ON events USING GIST (location)
    WHERE status = 'published';
CREATE INDEX idx_events_approx_location_gist
    ON events USING GIST (approx_location)
    WHERE status = 'published';
CREATE INDEX idx_events_active_upcoming
    ON events (niche_id, ends_at, starts_at)
    WHERE status = 'published';
CREATE INDEX idx_events_organizer
    ON events (organizer_id, starts_at DESC)
    WHERE status <> 'deleted';
CREATE INDEX idx_events_search_gin
    ON events USING GIN (search_vector);
CREATE INDEX idx_events_title_trgm
    ON events USING GIN (title gin_trgm_ops)
    WHERE status = 'published';
CREATE INDEX idx_events_landmark_trgm
    ON events USING GIN (landmark_hint gin_trgm_ops)
    WHERE status = 'published';

CREATE TABLE event_tags (
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    tag_id              UUID NOT NULL REFERENCES tags(id) ON DELETE RESTRICT,
    PRIMARY KEY (event_id, tag_id)
);

CREATE INDEX idx_event_tags_tag ON event_tags (tag_id, event_id);

-- Included from Day 1 to support M3 FR-EVT-6 & M5 FR-EVT-7 without breaking migrations
CREATE TABLE event_rsvps (
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status              TEXT NOT NULL
                        CHECK (status IN ('going', 'interested', 'pending_approval', 'approved', 'declined')),
    note                TEXT NULL CHECK (note IS NULL OR char_length(note) <= 200),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, user_id)
);

CREATE INDEX idx_event_rsvps_user ON event_rsvps (user_id, created_at DESC);

CREATE TABLE saved_events (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, event_id)
);

CREATE INDEX idx_saved_events_user ON saved_events (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. Following (M3 FR-FOL-1, FR-FOL-2)
-- ----------------------------------------------------------------------------

CREATE TABLE follows (
    follower_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type         TEXT NOT NULL CHECK (target_type IN ('organizer', 'event')),
    target_id           UUID NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, target_type, target_id)
);

CREATE INDEX idx_follows_target ON follows (target_type, target_id);

-- ----------------------------------------------------------------------------
-- 8. Wishes — Event Requests (M4 FR-WSH-1 .. FR-WSH-7)
-- ----------------------------------------------------------------------------

CREATE TABLE wishes (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id              UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    guest_actor_id          TEXT NULL,
    guest_name              TEXT NULL CHECK (guest_name IS NULL OR char_length(guest_name) <= 60),
    niche_id                UUID NOT NULL REFERENCES niches(id) ON DELETE RESTRICT,
    area_id                 UUID NULL REFERENCES areas(id) ON DELETE SET NULL,
    title                   TEXT NOT NULL
                            CHECK (char_length(title) BETWEEN 3 AND 100),
    details                 TEXT NOT NULL DEFAULT ''
                            CHECK (char_length(details) <= 500),
    preferred_timing        TEXT NOT NULL DEFAULT 'Flexible'
                            CHECK (char_length(preferred_timing) <= 80),
    -- Always quantized to 3 decimal places (~110m grid) by trigger below
    approx_location         geography(Point, 4326) NOT NULL,
    radius_meters           INTEGER NOT NULL DEFAULT 1000
                            CHECK (radius_meters BETWEEN 300 AND 5000),
    supporter_count         INTEGER NOT NULL DEFAULT 1 CHECK (supporter_count >= 0),
    status                  TEXT NOT NULL DEFAULT 'open'
                            CHECK (status IN ('open', 'fulfilled', 'expired', 'flagged_hidden', 'removed')),
    expires_at              TIMESTAMPTZ NOT NULL,
    fulfilled_by_event_id   UUID NULL REFERENCES events(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE events
    ADD CONSTRAINT fk_events_source_wish
    FOREIGN KEY (source_wish_id) REFERENCES wishes(id) ON DELETE SET NULL;

CREATE INDEX idx_wishes_approx_gist
    ON wishes USING GIST (approx_location)
    WHERE status = 'open';
CREATE INDEX idx_wishes_rank
    ON wishes (niche_id, status, supporter_count DESC, expires_at ASC)
    WHERE status = 'open';

CREATE TABLE wish_tags (
    wish_id             UUID NOT NULL REFERENCES wishes(id) ON DELETE CASCADE,
    tag_id              UUID NOT NULL REFERENCES tags(id) ON DELETE RESTRICT,
    PRIMARY KEY (wish_id, tag_id)
);

CREATE TABLE wish_supports (
    wish_id             UUID NOT NULL REFERENCES wishes(id) ON DELETE CASCADE,
    actor_key           TEXT NOT NULL,
    user_id             UUID NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (wish_id, actor_key)
);

-- ----------------------------------------------------------------------------
-- 9. Safety, Moderation & Rate Limiting (M2 FR-MOD-1 .. FR-MOD-4)
-- ----------------------------------------------------------------------------

CREATE TABLE reports (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id         UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    reporter_ip_hash    TEXT NULL,
    target_type         TEXT NOT NULL CHECK (target_type IN ('event', 'wish', 'user')),
    target_id           UUID NOT NULL,
    reason              TEXT NOT NULL
                        CHECK (char_length(reason) BETWEEN 2 AND 120),
    details             TEXT NULL CHECK (details IS NULL OR char_length(details) <= 500),
    status              TEXT NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open', 'resolved', 'dismissed')),
    resolution_action   TEXT NULL
                        CHECK (resolution_action IN ('dismiss', 'remove', 'restore', 'suspend')),
    resolved_by         UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    resolution_note     TEXT NULL CHECK (resolution_note IS NULL OR char_length(resolution_note) <= 500),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at         TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_reports_one_open_per_user
    ON reports (reporter_id, target_type, target_id)
    WHERE status = 'open' AND reporter_id IS NOT NULL;
CREATE INDEX idx_reports_queue
    ON reports (status, created_at ASC)
    WHERE status = 'open';
CREATE INDEX idx_reports_target_24h
    ON reports (target_type, target_id, created_at DESC);

CREATE TABLE blocks (
    blocker_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);

CREATE INDEX idx_blocks_blocked ON blocks (blocked_id);

CREATE TABLE rate_limit_buckets (
    bucket_key          TEXT NOT NULL,
    window_start        TIMESTAMPTZ NOT NULL,
    hit_count           INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (bucket_key, window_start)
);

-- ----------------------------------------------------------------------------
-- 10. Notifications, Push Subscriptions & Search Analytics (M3 / M4)
-- ----------------------------------------------------------------------------

CREATE TABLE notifications (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type                TEXT NOT NULL
                        CHECK (type IN ('new_event_followed', 'wish_fulfilled', 'event_cancelled', 'moderation_notice')),
    payload             JSONB NOT NULL DEFAULT '{}'::jsonb,
    read_at             TIMESTAMPTZ NULL,
    delivered_at        TIMESTAMPTZ NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_unread
    ON notifications (user_id, created_at DESC)
    WHERE read_at IS NULL;

CREATE TABLE push_subscriptions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint            TEXT NOT NULL UNIQUE,
    p256dh              TEXT NOT NULL,
    auth_secret         TEXT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE search_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    niche_slug          TEXT NULL,
    query_text          TEXT NOT NULL CHECK (char_length(query_text) <= 120),
    result_count        INTEGER NOT NULL CHECK (result_count >= 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_search_logs_zero_results
    ON search_logs (created_at DESC)
    WHERE result_count = 0;

-- ----------------------------------------------------------------------------
-- 11. Database Triggers: Search Vector & Wish Location Precision Enforcement
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_events_search_vector_update()
RETURNS TRIGGER AS $$
DECLARE
    v_venue_name TEXT := '';
    v_area_name  TEXT := '';
    v_tag_names  TEXT := '';
BEGIN
    IF NEW.venue_id IS NOT NULL THEN
        SELECT COALESCE(name, '') INTO v_venue_name FROM venues WHERE id = NEW.venue_id;
    END IF;
    IF NEW.area_id IS NOT NULL THEN
        SELECT COALESCE(name, '') INTO v_area_name FROM areas WHERE id = NEW.area_id;
    END IF;
    -- Uses 'simple' dictionary so Zambian proper nouns (Kabulonga, Chelston) are never mangled
    SELECT COALESCE(string_agg(t.name, ' '), '')
      INTO v_tag_names
      FROM event_tags et
      JOIN tags t ON t.id = et.tag_id
     WHERE et.event_id = NEW.id;

    NEW.search_vector :=
        setweight(to_tsvector('simple', COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector('simple', COALESCE(v_venue_name, '') || ' ' || COALESCE(NEW.custom_venue_name, '')), 'A') ||
        setweight(to_tsvector('simple', COALESCE(NEW.landmark_hint, '') || ' ' || COALESCE(v_area_name, '') || ' ' || v_tag_names), 'B') ||
        setweight(to_tsvector('simple', COALESCE(NEW.description, '')), 'C');
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_events_search_vector
    BEFORE INSERT OR UPDATE OF title, description, landmark_hint, custom_venue_name, venue_id, area_id
    ON events
    FOR EACH ROW
    EXECUTE FUNCTION fn_events_search_vector_update();

-- Recompute parent event search_vector when tags change
CREATE OR REPLACE FUNCTION fn_event_tags_refresh_search()
RETURNS TRIGGER AS $$
DECLARE
    v_event_id UUID := COALESCE(NEW.event_id, OLD.event_id);
BEGIN
    UPDATE events SET updated_at = now(), title = title WHERE id = v_event_id;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_event_tags_search
    AFTER INSERT OR DELETE ON event_tags
    FOR EACH ROW
    EXECUTE FUNCTION fn_event_tags_refresh_search();

-- Enforces reduced precision (~110m grid) on wish coordinates at DB level (SRS §4)
CREATE OR REPLACE FUNCTION fn_snap_wish_location()
RETURNS TRIGGER AS $$
DECLARE
    v_geom geometry := NEW.approx_location::geometry;
    v_lng  DOUBLE PRECISION := round(ST_X(v_geom)::numeric, 3)::double precision;
    v_lat  DOUBLE PRECISION := round(ST_Y(v_geom)::numeric, 3)::double precision;
BEGIN
    NEW.approx_location := ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326)::geography;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_wishes_snap_location
    BEFORE INSERT OR UPDATE OF approx_location
    ON wishes
    FOR EACH ROW
    EXECUTE FUNCTION fn_snap_wish_location();

-- ----------------------------------------------------------------------------
-- 12. Initial Seed Data (Lusaka Launch Niche, Disabled Alt Niche, Areas, Venues)
-- ----------------------------------------------------------------------------

-- Active Launch Niche: Tech, Creative & Builders
INSERT INTO niches (
    slug, name, city_name, country_code, default_timezone,
    hero_copy, empty_state_copy, default_center, default_zoom,
    default_filter_config, wishes_enabled, is_default, is_enabled
) VALUES (
    'lusaka-makers-tech',
    'Tech, Creative & Builders',
    'Lusaka',
    'ZM',
    'Africa/Lusaka',
    'Discover tech meetups, workshops, and creative sessions happening across Lusaka.',
    'No gatherings in this area yet. Try zooming out or checking this weekend.',
    ST_SetSRID(ST_MakePoint(28.2833, -15.4167), 4326)::geography,
    12.20,
    '{"datePreset":"upcoming","radiusKm":15,"defaultTagSlugs":["tech-meetup","workshop","design-art"]}'::jsonb,
    FALSE,
    TRUE,
    TRUE
);

-- Disabled Second Niche (proves multi-niche engine is pure data configuration)
INSERT INTO niches (
    slug, name, city_name, country_code, default_timezone,
    hero_copy, empty_state_copy, default_center, default_zoom,
    default_filter_config, wishes_enabled, is_default, is_enabled
) VALUES (
    'lusaka-weekend-markets',
    'Markets, Food & Outdoors',
    'Lusaka',
    'ZM',
    'Africa/Lusaka',
    'Find pop-up markets, food tastings, and outdoor gatherings in Lusaka.',
    'No markets listed in this neighborhood yet.',
    ST_SetSRID(ST_MakePoint(28.2833, -15.4167), 4326)::geography,
    12.20,
    '{"datePreset":"this_weekend","radiusKm":20,"defaultTagSlugs":["farmers-market","food-popup"]}'::jsonb,
    FALSE,
    FALSE,
    FALSE
);

-- Tags for Launch Niche (lusaka-makers-tech)
INSERT INTO tags (niche_id, name, slug, display_order)
SELECT n.id, v.name, v.slug, v.ord
FROM niches n
JOIN (VALUES
    ('Tech Meetup',       'tech-meetup',       10),
    ('Workshop',          'workshop',          20),
    ('Design & Art',      'design-art',        30),
    ('Founders & Pitch',  'founders-pitch',    40),
    ('Coworking Session', 'coworking-session', 50),
    ('Book & Film Club',  'book-film-club',    60),
    ('Acoustic & Poetry', 'acoustic-poetry',   70),
    ('Community Run',     'community-run',     80)
) AS v(name, slug, ord) ON TRUE
WHERE n.slug = 'lusaka-makers-tech';

-- Tags for Disabled Niche (lusaka-weekend-markets)
INSERT INTO tags (niche_id, name, slug, display_order)
SELECT n.id, v.name, v.slug, v.ord
FROM niches n
JOIN (VALUES
    ('Farmers Market',    'farmers-market',    10),
    ('Food Pop-up',       'food-popup',        20),
    ('Live Vinyl',        'live-vinyl',        30),
    ('Family Outdoors',   'family-outdoors',   40)
) AS v(name, slug, ord) ON TRUE
WHERE n.slug = 'lusaka-weekend-markets';

-- Lusaka Neighborhood Gazetteer (12 core areas)
INSERT INTO areas (name, slug, subtitle, aliases, center, default_zoom) VALUES
('Kabulonga',        'kabulonga',   'Kabulonga Mall · Centro',              ARRAY['Kabulonga Mall','Centro'],         ST_SetSRID(ST_MakePoint(28.3428, -15.4242), 4326)::geography, 14.0),
('Woodlands',        'woodlands',   'Woodlands Stadium · Pinnacle',         ARRAY['Woodlands Stadium','Pinnacle'],    ST_SetSRID(ST_MakePoint(28.3389, -15.4494), 4326)::geography, 14.0),
('Longacres',        'longacres',   'Alliance Française · Los Angeles Blvd',ARRAY['Alliance','Los Angeles Blvd'],     ST_SetSRID(ST_MakePoint(28.3082, -15.4209), 4326)::geography, 14.2),
('Rhodes Park',      'rhodes-park', 'Addis Ababa Dr · Great East',          ARRAY['Addis Ababa Dr','Great East'],     ST_SetSRID(ST_MakePoint(28.3036, -15.4052), 4326)::geography, 14.2),
('Roma',             'roma',        'Foxdale Court · Zambezi Rd',           ARRAY['Foxdale','Zambia Rd','Zambezi Rd'],ST_SetSRID(ST_MakePoint(28.3168, -15.3672), 4326)::geography, 13.8),
('Mass Media',       'mass-media',  'EastPark · Arcades · Manda Hill',      ARRAY['EastPark','Arcades','Manda Hill'], ST_SetSRID(ST_MakePoint(28.3198, -15.3941), 4326)::geography, 14.2),
('Olympia',          'olympia',     'Olympia Park · Katima Mulilo Rd',      ARRAY['Olympia Park','Katima Mulilo'],    ST_SetSRID(ST_MakePoint(28.2995, -15.3821), 4326)::geography, 14.0),
('Northmead',        'northmead',   'Northmead Market · Paseli Rd',         ARRAY['Northmead Market','Paseli Rd'],    ST_SetSRID(ST_MakePoint(28.2921, -15.4008), 4326)::geography, 14.2),
('CBD',              'cbd',         'Cairo Rd · Levy Junction',             ARRAY['Town','Cairo Rd','Levy Junction'], ST_SetSRID(ST_MakePoint(28.2825, -15.4166), 4326)::geography, 14.3),
('Showgrounds',      'showgrounds', 'Mulungushi · Great East Roundabout',   ARRAY['Agricultural Show','Great East'],  ST_SetSRID(ST_MakePoint(28.3125, -15.3996), 4326)::geography, 14.2),
('Ibex Hill',        'ibex-hill',   'Twin Palm Rd · American Embassy',      ARRAY['American Embassy','Twin Palm'],    ST_SetSRID(ST_MakePoint(28.3688, -15.4227), 4326)::geography, 13.8),
('UNZA / Great East','unza',        'University of Zambia · Great East Rd', ARRAY['University of Zambia','Kalingalinga'], ST_SetSRID(ST_MakePoint(28.3324, -15.3919), 4326)::geography, 14.0);

-- Seeded Notable Lusaka Venues (approximate real coordinates; verify in M0 SET-4)
INSERT INTO venues (name, area_id, location, landmark_hint, is_seeded)
SELECT v.name, a.id, ST_SetSRID(ST_MakePoint(v.lng, v.lat), 4326)::geography, v.hint, TRUE
FROM (VALUES
    ('BongoHive Consult',            'mass-media',  28.3212, -15.3955, 'Thabo Mbeki Rd, inside EastPark Mall business block, second floor'),
    ('EastPark Mall Piazza',         'mass-media',  28.3227, -15.3961, 'Central open courtyard facing the coffee strip, Great East Rd'),
    ('Alliance Française de Lusaka', 'longacres',   28.3087, -15.4234, '17 Alick Nkhata Rd, opposite Ministry of Justice annex gate'),
    ('Foxdale Court Courtyard',      'roma',        28.3149, -15.3636, 'Zambezi Rd, ground-level courtyard next to the bookshop'),
    ('Manda Hill Centre',            'mass-media',  28.3075, -15.3905, 'Main atrium near the Great East Rd pedestrian bridge entrance'),
    ('Levy Junction Atrium',         'cbd',         28.2827, -15.4086, 'Corner of Church Rd & Kabelenga Rd, ground floor plaza'),
    ('Arcades Shopping Centre',      'mass-media',  28.3279, -15.3966, 'Great East Rd, outdoor walkway beside the craft stalls'),
    ('Mulungushi Conference Centre', 'showgrounds', 28.3112, -15.3971, 'Kenneth Kaunda wing, off Great East Rd next to the main roundabout'),
    ('Kabulonga Centro Plaza',       'kabulonga',   28.3441, -15.4264, 'Kabulonga Rd, upstairs terrace behind the main car park'),
    ('UNZA Confucius Courtyard',     'unza',        28.3315, -15.3902, 'Great East Campus, 100 m east of the main library steps')
) AS v(name, area_slug, lng, lat, hint)
JOIN areas a ON a.slug = v.area_slug;
