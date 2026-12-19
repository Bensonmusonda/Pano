"""Idempotent Lusaka development data seeder.

Populates:
- Demo admin account (admin@pano.zm / password: pano-admin-2026)
- 3 realistic Lusaka community organizers
- 8 upcoming Lusaka events across seeded venues & neighborhoods
- 3 open neighborhood wishes (visible when wishesEnabled is toggled on)
"""
import asyncio
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select

from app.db import async_session_factory
from app.models import (
    Area,
    Event,
    EventTag,
    Niche,
    Tag,
    User,
    Venue,
    Wish,
    WishSupport,
    WishTag,
)
from app.schemas import Coordinates
from app.security import hash_password
from app.serializers import compute_approx_coords, coords_to_wkt


DEMO_USERS = [
    {
        "email": "admin@pano.zm",
        "display_name": "Pano Admin",
        "bio": "Lusaka events curator & community moderator.",
        "role": "admin",
        "password": "pano-admin-2026",
    },
    {
        "email": "kondwani@lusakabuilders.zm",
        "display_name": "Kondwani Tembo",
        "bio": "Civic open-data tinkerer and weekend runner around Great East Rd.",
        "role": "member",
        "password": "pano-demo-user",
    },
    {
        "email": "mwila@creativeluz.zm",
        "display_name": "Mwila Chanda",
        "bio": "Product designer & zine maker hosting creative mornings in Mass Media.",
        "role": "member",
        "password": "pano-demo-user",
    },
    {
        "email": "chileshe@acousticlsk.zm",
        "display_name": "Chileshe Mumba",
        "bio": "Curating intimate spoken-word and acoustic evenings in Longacres.",
        "role": "member",
        "password": "pano-demo-user",
    },
]


async def seed_dev_data() -> None:
    async with async_session_factory() as db:
        niche = (
            await db.execute(select(Niche).where(Niche.slug == "lusaka-makers-tech"))
        ).scalar_one_or_none()
        if niche is None:
            raise RuntimeError("Run `alembic upgrade head` before seeding dev data.")

        users_by_email: dict[str, User] = {}
        for u in DEMO_USERS:
            existing = (
                await db.execute(select(User).where(User.email == u["email"]))
            ).scalar_one_or_none()
            if existing is None:
                existing = User(
                    email=u["email"],
                    display_name=u["display_name"],
                    bio=u["bio"],
                    role=u["role"],
                    password_hash=hash_password(u["password"]),
                    email_verified_at=datetime.now(UTC),
                )
                db.add(existing)
                await db.flush()
            users_by_email[u["email"]] = existing

        tags_rows = (
            await db.execute(select(Tag).where(Tag.niche_id == niche.id))
        ).scalars().all()
        tags_by_slug = {t.slug: t for t in tags_rows}

        areas_rows = (await db.execute(select(Area))).scalars().all()
        areas_by_slug = {a.slug: a for a in areas_rows}

        venues_rows = (await db.execute(select(Venue))).scalars().all()
        venues_by_name = {v.name: v for v in venues_rows}

        existing_event_count = int(
            (await db.execute(select(func.count()).select_from(Event))).scalar_one()
        )
        now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)

        if existing_event_count == 0:
            sample_events = [
                {
                    "title": "Deep Work Coworking Morning",
                    "description": "Bring your laptop and headphones for three focused 50-minute sprints with short coffee breaks in the atrium.",
                    "organizer": "mwila@creativeluz.zm",
                    "venue": "Manda Hill Centre",
                    "area": "mass-media",
                    "lat": -15.3905,
                    "lng": 28.3075,
                    "hint": "Main atrium near the Great East Rd pedestrian bridge entrance",
                    "offset_hours": 18,
                    "duration_hours": 3,
                    "tone": "eucalyptus",
                    "tags": ["coworking-session"],
                },
                {
                    "title": "Founders Open Pitch & Feedback Evening",
                    "description": "Five early-stage Lusaka builders share 5-minute product demos followed by candid peer Q&A. No slides required.",
                    "organizer": "kondwani@lusakabuilders.zm",
                    "venue": "Levy Junction Atrium",
                    "area": "cbd",
                    "lat": -15.4086,
                    "lng": 28.2827,
                    "hint": "Corner of Church Rd & Kabelenga Rd, ground floor plaza",
                    "offset_hours": 28,
                    "duration_hours": 2,
                    "tone": "sand",
                    "tags": ["founders-pitch", "tech-meetup"],
                },
                {
                    "title": "Longacres Acoustic & Poetry Circle",
                    "description": "Unplugged guitar sets and Lusaka spoken-word readings on the garden lawn. Open mic sign-up starts 20 minutes before.",
                    "organizer": "chileshe@acousticlsk.zm",
                    "venue": "Alliance Française de Lusaka",
                    "area": "longacres",
                    "lat": -15.4234,
                    "lng": 28.3087,
                    "hint": "17 Alick Nkhata Rd, opposite Ministry of Justice annex gate",
                    "offset_hours": 52,
                    "duration_hours": 3,
                    "tone": "clay",
                    "tags": ["acoustic-poetry", "design-art"],
                },
                {
                    "title": "Practical PostGIS & Civic Mapping Workshop",
                    "description": "Hands-on session mapping Lusaka landmarks with OpenStreetMap, PMTiles, and spatial SQL. Beginners welcome.",
                    "organizer": "kondwani@lusakabuilders.zm",
                    "venue": "Mulungushi Conference Centre",
                    "area": "showgrounds",
                    "lat": -15.3971,
                    "lng": 28.3112,
                    "hint": "Kenneth Kaunda wing, off Great East Rd next to the main roundabout",
                    "offset_hours": 72,
                    "duration_hours": 3,
                    "tone": "slate",
                    "tags": ["workshop", "tech-meetup"],
                },
                {
                    "title": "Saturday 5K Builders & Designers Run",
                    "description": "Conversational-pace 5 km loop around EastPark and UNZA Great East corridor followed by espresso in the piazza.",
                    "organizer": "kondwani@lusakabuilders.zm",
                    "venue": "EastPark Mall Piazza",
                    "area": "mass-media",
                    "lat": -15.3961,
                    "lng": 28.3227,
                    "hint": "Central open courtyard facing the coffee strip, Great East Rd",
                    "offset_hours": 90,
                    "duration_hours": 2,
                    "tone": "eucalyptus",
                    "tags": ["community-run"],
                },
                {
                    "title": "BongoHive Hardware & Embedded Tinkering Lab",
                    "description": "Bring your ESP32, Raspberry Pi, or solar sensor prototypes for shared bench testing and troubleshooting.",
                    "organizer": "mwila@creativeluz.zm",
                    "venue": "BongoHive Consult",
                    "area": "mass-media",
                    "lat": -15.3955,
                    "lng": 28.3212,
                    "hint": "Thabo Mbeki Rd, inside EastPark Mall business block, second floor",
                    "offset_hours": 118,
                    "duration_hours": 3,
                    "tone": "chalk",
                    "tags": ["workshop", "tech-meetup"],
                },
                {
                    "title": "Southern African Documentary & Short Film Night",
                    "description": "Outdoor courtyard screening of three independent short documentaries from Zambia and Zimbabwe with director commentary.",
                    "organizer": "chileshe@acousticlsk.zm",
                    "venue": "Foxdale Court Courtyard",
                    "area": "roma",
                    "lat": -15.3636,
                    "lng": 28.3149,
                    "hint": "Zambezi Rd, ground-level courtyard next to the bookshop",
                    "offset_hours": 144,
                    "duration_hours": 3,
                    "tone": "slate",
                    "tags": ["book-film-club", "design-art"],
                },
                {
                    "title": "Kabulonga Editorial & Zine Sketchbook Meetup",
                    "description": "Relaxed Sunday afternoon layout swap for illustrators, writers, and independent print makers.",
                    "organizer": "mwila@creativeluz.zm",
                    "venue": "Kabulonga Centro Plaza",
                    "area": "kabulonga",
                    "lat": -15.4264,
                    "lng": 28.3441,
                    "hint": "Kabulonga Rd, upstairs terrace behind the main car park",
                    "offset_hours": 166,
                    "duration_hours": 2,
                    "tone": "sand",
                    "tags": ["design-art"],
                },
            ]

            for item in sample_events:
                coords = Coordinates(lat=item["lat"], lng=item["lng"])
                approx = compute_approx_coords(coords, item["title"])
                venue = venues_by_name.get(item["venue"])
                area = areas_by_slug.get(item["area"])
                starts = now + timedelta(hours=item["offset_hours"])
                ends = starts + timedelta(hours=item["duration_hours"])

                evt = Event(
                    organizer_id=users_by_email[item["organizer"]].id,
                    niche_id=niche.id,
                    venue_id=venue.id if venue else None,
                    area_id=area.id if area else None,
                    title=item["title"],
                    description=item["description"],
                    starts_at=starts,
                    ends_at=ends,
                    location=coords_to_wkt(coords),
                    approx_location=coords_to_wkt(approx),
                    custom_venue_name=item["venue"],
                    area_name_override=area.name if area else "Lusaka",
                    landmark_hint=item["hint"],
                    poster_tone=item["tone"],
                    status="published",
                    source="user",
                )
                db.add(evt)
                await db.flush()

                for slug in item["tags"]:
                    tag = tags_by_slug.get(slug)
                    if tag:
                        db.add(EventTag(event_id=evt.id, tag_id=tag.id))

        existing_wish_count = int(
            (await db.execute(select(func.count()).select_from(Wish))).scalar_one()
        )
        if existing_wish_count == 0:
            sample_wishes = [
                {
                    "title": "Beginner TypeScript & React study jam near UNZA",
                    "details": "Looking for a weekend peer study group around Great East Campus with reliable power sockets.",
                    "area": "unza",
                    "timing": "Weekend mornings",
                    "author": "kondwani@lusakabuilders.zm",
                    "tags": ["workshop", "tech-meetup"],
                },
                {
                    "title": "Quiet evening book club in Woodlands",
                    "details": "Monthly African fiction discussion over tea in Woodlands or Kabulonga.",
                    "area": "woodlands",
                    "timing": "Weekday evenings",
                    "author": "chileshe@acousticlsk.zm",
                    "tags": ["book-film-club"],
                },
            ]
            for w_item in sample_wishes:
                area = areas_by_slug[w_item["area"]]
                author = users_by_email[w_item["author"]]
                wish = Wish(
                    creator_id=author.id,
                    niche_id=niche.id,
                    area_id=area.id,
                    title=w_item["title"],
                    details=w_item["details"],
                    preferred_timing=w_item["timing"],
                    approx_location=area.center,
                    supporter_count=1,
                    status="open",
                    expires_at=now + timedelta(days=30),
                )
                db.add(wish)
                await db.flush()
                db.add(
                    WishSupport(
                        wish_id=wish.id,
                        actor_key=str(author.id),
                        user_id=author.id,
                    )
                )
                for slug in w_item["tags"]:
                    tag = tags_by_slug.get(slug)
                    if tag:
                        db.add(WishTag(wish_id=wish.id, tag_id=tag.id))

        await db.commit()
        print("Seeded Lusaka dev accounts, 8 upcoming events, and 2 wishes.")


if __name__ == "__main__":
    asyncio.run(seed_dev_data())
