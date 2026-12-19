# Software Requirements Specification: Local Events Map Platform

Working title: TBD\
Version: 0.1 (draft)\
Date: 18 December 2026\
Author: Musonda\
Status: Draft for review

## 1. Introduction

### 1.1 Purpose

This document specifies the requirements for a map-based platform where people create and discover local events. It defines what the system must do, the constraints it works under, and the order in which features should be built. It is the reference for design, implementation and testing.

### 1.2 Scope

The platform lets organizers publish events by dropping a pin on a map, tagging them, and describing the location with a landmark hint. Attendees browse and filter events around them. A secondary feature, Wishes, lets users ask for events to be set up in an area and lets others signal interest without hosting.

The system is built as a general engine and launched pointed at one niche. The niche is expressed as data and configuration (tags, default filters, seeded content, copy), never as hard-coded logic.

The initial market is Lusaka, Zambia, with the design kept portable to other cities.

**In scope for v1:** accounts, event creation with pin and landmark hint, tags, map browsing and filtering, event detail, directions deep-links, reporting and blocking, basic admin moderation, self-hosted map tiles.

**Out of scope for v1:** turn-by-turn navigation, ticketing and payments, in-app messaging between users, communities, interest matching, native mobile apps.

### 1.3 Definitions

- **Event:** a gathering with a title, time, place and tags, created by an organizer.
- **Venue:** a reusable named place with coordinates, created from organizer pin drops.
- **Landmark hint:** free-text description of how to find a place (for example, “opposite the mall, second gate”).
- **Wish:** a request for an event of a given kind in a given area, which other users can back.
- **Niche:** the launch category of events (for example, tech meetups), implemented as a set of tags and defaults.
- **PMTiles:** a single-file vector tile archive served over HTTP range requests.
- **PWA:** progressive web app.

### 1.4 References

- MapLibre GL JS, Protomaps/PMTiles, OpenStreetMap, PostgreSQL with PostGIS documentation.

## 2. Overall Description

### 2.1 Product perspective

A standalone web application delivered as a mobile-first PWA. It consists of a client, an API, a PostgreSQL/PostGIS database, object storage for images and map tiles, and an admin interface. Map tiles are self-hosted from a PMTiles file extracted for Zambia or Lusaka, so there is no per-request map vendor cost.

### 2.2 User classes

| Class | Description |
| --- | --- |
| Visitor | Browses events and the map without an account. |
| Attendee | Registered user who saves events, follows organizers, backs wishes. |
| Organizer | Registered user who creates and manages events. Any user can become one. |
| Moderator/Admin | Reviews reports, removes content, manages tags and the niche configuration. |

### 2.3 Operating environment

- Mid-range Android phones on mobile data are the primary target, followed by desktop browsers.
- Variable connectivity. The app must degrade gracefully on slow or intermittent networks.

### 2.4 Design constraints

- Map rendering with MapLibre GL JS; tiles from a self-hosted PMTiles file.
- Geospatial queries with PostGIS.
- Tags and categories are database rows, not code enums.
- Place search must work with landmarks and names, since street addresses are inconsistent in Lusaka.
- Low hosting cost; no dependency on paid map APIs.

### 2.5 Assumptions and dependencies

- OpenStreetMap coverage of Lusaka is adequate for a basemap, with gaps to be corrected in OSM where found.
- Organizers can be recruited to post events; initial content will be seeded manually.
- Users can open directions in an external maps app (Google Maps, Waze or a `geo:` handler).

## 3. Functional Requirements

Priority: **M** = must (v1), **S** = should (v2), **C** = could (parked until evidence of need).

### 3.1 Accounts and profiles

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-ACC-1 | Users can register and log in with email or phone number plus a password or one-time code. | M |
| FR-ACC-2 | Users have a profile with display name, avatar and short bio. | M |
| FR-ACC-3 | Organizer profiles show event history and follower count. | S |
| FR-ACC-4 | Users can delete their account and associated personal data. | M |

### 3.2 Events

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-EVT-1 | An organizer can create an event with title, description, start and end time, tags and optional cover image or flyer. | M |
| FR-EVT-2 | The organizer places the event by dropping a pin on the map or choosing an existing venue. | M |
| FR-EVT-3 | Every event has a landmark hint field (free text). | M |
| FR-EVT-4 | An organizer can edit, cancel or delete their own events. | M |
| FR-EVT-5 | Events support recurrence (weekly, monthly). | S |
| FR-EVT-6 | Events show an attendee interest count and an “I’m going” action. | S |
| FR-EVT-7 | Private events reveal exact location only to approved RSVPs. | S |
| FR-EVT-8 | Past events are hidden from default views but retained for organizer history. | M |

### 3.3 Venues

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-VEN-1 | When an organizer names a pinned place, the system stores it as a reusable venue. | S |
| FR-VEN-2 | Venue name autocomplete when creating events, ranked by proximity and usage. | S |
| FR-VEN-3 | Admins can merge duplicate venues and correct coordinates. | S |

### 3.4 Map and discovery

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-MAP-1 | The home screen shows a full-screen map with event pins and a draggable bottom sheet of event cards. | M |
| FR-MAP-2 | Map and list stay in sync: moving the map updates the list; selecting a card highlights its pin. | M |
| FR-MAP-3 | Users can recentre on their location, with permission, or search and choose an area manually. | M |
| FR-MAP-4 | Pins cluster at low zoom levels. | M |
| FR-DIS-1 | Users can filter by tag, date range (today, this weekend, custom) and distance radius. | M |
| FR-DIS-2 | Users can search events by title, tag and venue or landmark name. | M |
| FR-DIS-3 | The configured launch niche provides the default filter and the curated tag set shown first. | M |
| FR-DIS-4 | Users can save events to a personal list. | S |

### 3.5 Tags

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-TAG-1 | Tags are stored in the database and managed by admins. | M |
| FR-TAG-2 | Tags can be grouped under niches, and a niche can be enabled or disabled by configuration. | M |
| FR-TAG-3 | Organizers can suggest new tags, which admins approve. | C |

### 3.6 Directions

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-DIR-1 | Each event has a “Get directions” action that deep-links into the user’s maps app using the event coordinates. | M |
| FR-DIR-2 | Alternative links for Waze and a `geo:` URI are offered. | S |
| FR-DIR-3 | Show estimated travel time on cards via a self-hosted routing engine. | C |

The platform does not implement turn-by-turn navigation.

### 3.7 Following

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-FOL-1 | Users can follow organizers and are notified of their new events. | S |
| FR-FOL-2 | Users can follow recurring events. | S |

### 3.8 Wishes (event requests)

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-WSH-1 | A user can create a wish with an approximate location (pin or area), tags and short description. | S |
| FR-WSH-2 | Other users can back a wish; the supporter count is displayed. | S |
| FR-WSH-3 | Wishes appear on the map with a visually distinct marker from events. | S |
| FR-WSH-4 | An organizer can fulfil a wish, converting it into an event and notifying all supporters. | S |
| FR-WSH-5 | Wishes expire after a configurable period without new support. | S |
| FR-WSH-6 | Wish creation is rate-limited per account. | S |
| FR-WSH-7 | Organizers can browse wishes ranked by supporter count in their area. | S |

### 3.9 Safety and moderation

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-MOD-1 | Users can report events, wishes and profiles with a reason. | M |
| FR-MOD-2 | Users can block other users. | M |
| FR-MOD-3 | Admins have a queue to review reports and remove or restore content, and suspend accounts. | M |
| FR-MOD-4 | Event creation is rate-limited per account. | M |
| FR-MOD-5 | Organizers of large or ticketed events can be marked verified. | S |
| FR-MOD-6 | New accounts are limited to public venues until they have a posting history. | C |

### 3.10 Administration

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-ADM-1 | Admins can create, edit and retire tags and niches. | M |
| FR-ADM-2 | Admins can create events on behalf of organizers to seed content, marked with their source. | M |
| FR-ADM-3 | Basic analytics: events created, active users, searches with no results. | S |

### 3.11 Notifications

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-NOT-1 | Web push or email notifications for followed organizers and fulfilled wishes. | S |
| FR-NOT-2 | Users can control notification preferences. | S |

## 4. Data Requirements

Core entities and key attributes. Geometry columns use PostGIS `geography(Point, 4326)` with spatial indexes.

- **User:** id, display name, contact, password hash or auth identifier, avatar, bio, role, status, created at.
- **Event:** id, organizer id, title, description, starts at, ends at, location, venue id (optional), landmark hint, cover image, visibility, status, source (user or admin-seeded), recurrence rule.
- **Venue:** id, name, location, landmark hint, created by, usage count.
- **Tag:** id, name, slug, niche id, active.
- **Niche:** id, name, default filter config, enabled.
- **EventTag:** event id, tag id.
- **Follow:** follower id, target type, target id.
- **Wish:** id, creator id, approximate location, radius, description, status, created at, expires at, fulfilled by event id.
- **WishTag:** wish id, tag id.
- **WishSupport:** wish id, user id, created at.
- **Report:** id, reporter id, target type, target id, reason, status, resolved by.
- **Block:** blocker id, blocked id.
- **SavedEvent:** user id, event id.

Privacy rules: exact coordinates of private events are never returned by the API to users who are not approved. Wish locations are stored and displayed at reduced precision.

## 5. External Interface Requirements

### 5.1 User interface

- Mobile-first layout with the map filling the screen and a draggable bottom sheet of event cards.
- Poster-forward event cards using organizer flyers or cover images.
- Skeleton loaders and designed empty states, so a sparse map still feels intentional.
- Light and dark themes; touch targets suitable for one-handed use.
- Accessible contrast and text sizing.

### 5.2 Software interfaces

- PMTiles archive served from static or object storage over HTTP range requests.
- Basemap style compatible with MapLibre GL JS.
- Deep-link URL schemes for external maps apps.
- Optional: email or web push provider for notifications; object storage for uploads.

### 5.3 Hardware interfaces

- Browser geolocation API for “near me”.

## 6. Non-Functional Requirements

### 6.1 Performance

- First meaningful paint under 3 seconds on a mid-range Android phone on a 3G/4G connection.
- Initial JavaScript payload kept small; map tiles and images loaded lazily.
- Nearby-event queries return in under 500 ms at 50,000 events.
- Images are resized and compressed on upload.

### 6.2 Reliability and availability

- Target 99% availability in the early stage.
- Daily database backups with a tested restore.
- The PWA shows a useful offline state and cached recent events when offline.

### 6.3 Security

- All traffic over HTTPS.
- Passwords hashed with a modern algorithm; no plaintext secrets in code.
- Input validation and output encoding to prevent injection and XSS.
- File upload validation (type, size) and image re-encoding.
- Authorization checks on all organizer and admin actions.
- Rate limiting on authentication, creation and reporting endpoints.

### 6.4 Privacy

- Collect only the data needed to operate the service.
- Location permission is requested only when the user taps “near me”.
- Users can delete their accounts and data.
- Clear terms and a privacy policy before public launch.

### 6.5 Safety

- Public venues are the default for events.
- Report and block are available from every event, wish and profile.
- Moderation response target: reported content reviewed within 24 hours once live.

### 6.6 Usability

- A new organizer can publish an event in under two minutes.
- A visitor can find an event of interest without creating an account.

### 6.7 Maintainability and portability

- Niche and city configuration live in data; adding a niche requires no code deploy.
- Infrastructure choices avoid vendor lock-in, so tiles and storage can move between hosts.
- Automated tests for geospatial queries and permission rules.

### 6.8 Cost

- Map tiles self-hosted; no per-view map fees.
- Hosting cost for v1 kept within a small fixed monthly budget.

## 7. Release Plan

| Milestone | Content |
| --- | --- |
| M0 Proof of map | Lusaka PMTiles served from own storage; MapLibre map with hardcoded clickable pins. |
| M1 Core events | Accounts, create event with pin and landmark hint, tags, map and list browsing, filters, event detail, directions link. |
| M2 Safety and seeding | Reporting, blocking, admin queue, admin-seeded events, rate limits; soft launch with the first niche. |
| M3 Engagement | Venues autocomplete, follow organizer, saved events, notifications. |
| M4 Wishes | Wish creation, backing, map markers, fulfil-to-event flow, expiry. |
| M5 Review | Evaluate usage data to decide on private events, recurrence, communities and routing estimates. |

## 8. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Cold start: too few events and organizers | Map feels empty; users leave | Seed events manually; launch in one niche; recruit organizers personally. |
| Fake or unsafe events | User harm, loss of trust | Reporting, rate limits, verification, public venues by default. |
| Weak OSM data in Lusaka | Poor basemap and search | Check coverage early; correct OSM; rely on own venue table and landmark hints. |
| Scope creep | Never reaches a usable v1 | Strict v1 list; parked features need evidence. |
| Moderation workload | Burnout, unsafe content lingers | Simple tooling, rate limits, community reporting. |
| Poor performance on low-end devices | Users bounce | Performance budget, vector tiles, lazy loading, image compression. |

## 9. Open Questions

- Final product name and branding.
- Technology choices for backend, frontend framework and hosting.
- Authentication method: phone number, email or both.
- Launch niche and launch area within Lusaka.
- Whether wishes move into v1 if demand-signalling proves to be the core hook.
- Moderation policy and terms of use wording.
