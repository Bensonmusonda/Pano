# REST API Specification

**Base URL:** `/api/v1` (local dev: `http://localhost:8000/api/v1`, prod: `https://api.<domain>/api/v1`)  
**Machine-readable contract:** [openapi.yaml](file:///D:/Projects/Pano/docs/openapi.yaml)  
**Frontend contract mirror:** `src/api/*` (one TypeScript function per endpoint, defined in [frontend-architecture.md](file:///D:/Projects/Pano/docs/frontend-architecture.md))

---

## 1. Conventions

- **JSON naming:** `camelCase` keys in requests and responses.
- **Coordinates:** Always explicit objects `{ "lat": -15.4167, "lng": 28.2833 }`. Never anonymous `[lat, lng]` or `[lng, lat]` arrays in JSON DTOs.
- **Bounding box query param (`bbox`):** `west,south,east,north` (e.g. `28.20,-15.48,28.38,-15.35`), matching MapLibre `LngLatBounds.toArray()`.
- **Timestamps:** ISO-8601 UTC strings (`2026-12-20T16:00:00Z`).
- **Authentication:** `HttpOnly`, `Secure`, `SameSite=Lax` session cookie (`pano_session`). Mobile/CLI clients may also send `Authorization: Bearer <token>` (documented in `openapi.yaml`).
- **Pagination:** Cursor-based (`cursor` opaque string, `limit` default `20`, max `100`). Map pin fetches accept `limit=200`.
- **Standard Error Envelope:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Please describe a landmark so guests can find the place.",
      "fieldErrors": { "landmarkHint": "Required (3–240 characters)." }
    }
  }
  ```
- **Spatial Privacy Rules (enforced server-side before JSON serialization):**
  - `visibility = "private"` events viewed by non-authorized callers return `location = approx_location`, `isLocationApproximate = true`, `venue = null`, and `landmarkHint = null`.
  - Wishes always store and return quantized `~110 m` grid coordinates (`approxLocation`) plus `radiusMeters`.
- **Mutual Block Rules (M2+):** Authenticated callers never receive events, wishes, or profiles belonging to users they blocked or who blocked them.

---

## 2. Endpoint Reference (Tagged by Milestone)

Auth legend: **Public** = anyone (Visitor) | **Auth** = signed-in active user | **Owner** = creator/organizer (or Admin) | **Admin** = `role === "admin"`.

### 2.1 System, Config & Area Lookup

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M0** | `GET /health` | Public | — *(infra)* | — | `{ status, db, postgisVersion, timestamp }` | Liveness and PostGIS connectivity check. |
| **M1** | `GET /config` | Public | `getAppConfig(niche?)` | Query: `niche?` | `AppConfig` (`activeNiche`, `enabledNiches[]`, `allNiches[]`, `tags[]`) | Load active niche config, curated tags, map bounds, and feature flags. |
| **M1** | `GET /tags` | Public | `listTags(nicheSlug?, includeInactive?)` | Query: `niche?`, `includeInactive?` | `Tag[]` | List active tags for a niche (or include inactive for admin). |
| **M1** | `GET /areas` | Public | `searchAreas(query?)` | Query: `q?` | `Area[]` | Search seeded Lusaka neighborhoods/landmarks for manual map jumping (`FR-MAP-3`). |

### 2.2 Accounts, Auth & Profiles

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M1** | `POST /auth/otp/request` | Public | `requestEmailOtp(payload)` | `{ email }` | `{ sent: true, expiresInSeconds }` | Send a 6-digit login/signup OTP via email (rate-limited). |
| **M1** | `POST /auth/otp/verify` | Public | `verifyEmailOtp(payload)` | `{ email, code, displayName? }` | `{ user: UserProfile, isNewUser }` *(sets session cookie)* | Verify OTP and start a session (creates user on first login). |
| **M1** | `POST /auth/register` | Public | `registerWithPassword(payload)` | `{ email, password, displayName }` | `{ user: UserProfile }` *(sets cookie)* | Register an account with email and Argon2id password. |
| **M1** | `POST /auth/login` | Public | `loginWithPassword(payload)` | `{ email, password }` | `{ user: UserProfile }` *(sets cookie)* | Sign in with email and password. |
| **M1** | `POST /auth/logout` | Public/Auth | `logout()` | — | `204 No Content` *(clears cookie)* | Revoke current session and clear cookie. |
| **M1** | `GET /me` | Public/Auth | `getCurrentUser()` | — | `UserProfile \| null` | Return current signed-in user profile (`savedEventIds`, `themePreference`) or `null` when anonymous. |
| **M1** | `PATCH /me` | Auth | `updateCurrentUser(payload)` | `{ displayName?, bio?, avatarUrl?, themePreference?, savedEventIds? }` | `UserProfile` | Update display name, bio, avatar, theme, or sync bookmarked `savedEventIds`. |
| **M2** | `DELETE /me` | Auth | `deleteAccount(payload)` | `{ confirmText: "DELETE" }` | `204 No Content` | Anonymize personal data, revoke sessions, and cancel future events (`FR-ACC-4`). |
| **M1** | `GET /users/{userId}` | Public | `getUserProfile(userId)` | Path: `userId` | `UserSummary` | View public organizer/user profile summary. |

### 2.3 Media Uploads

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M1** | `POST /uploads/media` | Auth | `uploadMedia(file, purpose)` | `multipart/form-data`: `file` (max 5 MB), `purpose` (`flyer` \| `avatar`) | `MediaUploadResult` (`url`, `sizeBytes`, `width`, `height`, `mimeType`) | Validate image magic bytes, strip EXIF/GPS, save `1200w` + `480w` WebP variants to local/R2 storage. |

### 2.4 Events

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M1** | `GET /events` | Public | `listEvents(params)` | Query: `bbox?`, `lat?`, `lng?`, `radiusKm?`, `niche?`, `tagSlugs?` (comma-sep), `datePreset?` (`today` \| `this_weekend` \| `upcoming` \| `custom`), `startsAfter?`, `endsBefore?`, `q?`, `includePast?`, `organizerId?`, `cursor?`, `limit?` | `PaginatedEvents` (`{ items: EventSummary[], totalCount, nextCursor }`) | Spatial + filtered browse powering both map pins and bottom-sheet list. |
| **M1** | `GET /events/batch` | Public | `getEventsByIds(eventIds)` | Query: `ids` (comma-sep) | `EventSummary[]` | Hydrate bookmarked events by IDs for `/saved`. |
| **M1** | `GET /events/{eventId}` | Public | `getEvent(eventId)` | Path: `eventId` | `EventDetail` | Full event details, venue/landmark hint, organizer summary, directions coordinates (masked if private). |
| **M1** | `POST /events` | Auth | `createEvent(payload)` | `CreateEventRequest` | `201 EventDetail` | Publish a new event with pin/venue, landmark hint, tags, and optional cover media. |
| **M1** | `PATCH /events/{eventId}` | Owner | `updateEvent(eventId, payload)` | `UpdateEventRequest` (partial) | `EventDetail` | Edit an existing event owned by the current user (or admin). |
| **M1** | `POST /events/{eventId}/cancel` | Owner | `cancelEvent(eventId, payload?)` | `{ reason? }` | `EventDetail` (`status: "cancelled"`) | Cancel event: hides from map browse, keeps link alive with cancelled notice. |
| **M1** | `DELETE /events/{eventId}` | Owner | `deleteEvent(eventId)` | Path: `eventId` | `{ deleted: true }` | Soft-delete event (`status: "deleted"`), returning 404 publicly. |
| **M3** | `POST /events/{eventId}/rsvp` | Auth | `setEventRsvp(eventId, status)` | `{ status: "going" \| "interested" \| "request_access" }` | `{ status, goingCount, interestedCount }` | Mark attendance/interest or request private event access (`FR-EVT-6`, `FR-EVT-7`). |
| **M3** | `DELETE /events/{eventId}/rsvp` | Auth | `removeEventRsvp(eventId)` | Path: `eventId` | `{ goingCount, interestedCount }` | Remove RSVP or interest from an event. |
| **M3** | `PUT /events/{eventId}/save` | Auth | `saveEvent(eventId)` | — | `{ saved: true }` | Bookmark event to user's personal saved list (`FR-DIS-4`). |
| **M3** | `DELETE /events/{eventId}/save` | Auth | `unsaveEvent(eventId)` | — | `{ saved: false }` | Remove event from personal saved list. |
| **M3** | `GET /me/saved-events` | Auth | `listSavedEvents(cursor?)` | Query: `cursor?`, `limit?` | `{ items: EventCard[], nextCursor }` | List events bookmarked by the signed-in user. |
| **M5** | `GET /events/{eventId}/rsvps` | Owner | `listEventRsvps(eventId)` | Query: `status?` | `{ items: EventRsvp[] }` | View and manage private event RSVP requests. |
| **M5** | `PATCH /events/{eventId}/rsvps/{userId}` | Owner | `decideEventRsvp(eventId, userId, status)` | `{ status: "approved" \| "declined" }` | `EventRsvp` | Approve or decline private event access (unlocks exact coords & landmark hint). |

### 2.5 Venues

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M1** | `GET /venues` | Public | `searchVenues(params)` | Query: `q?`, `lat?`, `lng?`, `limit?` | `Venue[]` | Lookup seeded Lusaka venues in M1; proximity+usage autocomplete (`FR-VEN-2`). |
| **M3** | `POST /venues` | Auth | `createVenue(payload)` | `{ name, location, landmarkHint, areaId? }` | `201 Venue` | Save a named pin drop as a reusable venue (`FR-VEN-1`). |
| **M3** | `PATCH /admin/venues/{venueId}` | Admin | `adminUpdateVenue(venueId, payload)` | `{ name?, location?, landmarkHint?, status? }` | `Venue` | Fix coordinates or metadata on a venue (`FR-VEN-3`). |
| **M3** | `POST /admin/venues/merge` | Admin | `adminMergeVenues(payload)` | `{ sourceVenueId, targetVenueId }` | `{ mergedIntoVenueId, movedEventsCount }` | Merge duplicate venue into canonical venue and repoint events (`FR-VEN-3`). |

### 2.6 Following & Notifications (M3)

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M3** | `PUT /follows` | Auth | `followTarget(payload)` | `{ targetType: "organizer" \| "event", targetId }` | `{ following: true }` | Follow an organizer or recurring event (`FR-FOL-1`, `FR-FOL-2`). |
| **M3** | `DELETE /follows/{targetType}/{targetId}` | Auth | `unfollowTarget(targetType, targetId)` | Path params | `{ following: false }` | Stop following an organizer or event. |
| **M3** | `GET /me/notifications` | Auth | `listNotifications(cursor?)` | Query: `cursor?`, `limit?` | `{ items: Notification[], unreadCount, nextCursor }` | Fetch in-app notifications feed (`FR-NOT-1`). |
| **M3** | `POST /me/notifications/read` | Auth | `markNotificationsRead(ids?)` | `{ ids?: string[] }` | `{ unreadCount }` | Mark selected or all notifications as read. |
| **M3** | `POST /me/push-subscriptions` | Auth | `registerPushSubscription(sub)` | `{ endpoint, p256dh, authSecret }` | `{ subscribed: true }` | Register browser Web Push subscription (`FR-NOT-1`). |

### 2.7 Wishes — Event Requests (M4)

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M4** | `GET /wishes` | Public | `listWishes(params)` | Query: `niche?`, `areaSlug?` | `EventWish[]` | Browse active neighborhood wishes ranked by support count (`FR-WSH-3`, `FR-WSH-7`). |
| **M4** | `POST /wishes` | Public/Auth | `createWish(payload)` | `{ nicheSlug?, title, details?, areaSlug, areaName, preferredTiming, tagSlugs[], guestName? }` | `201 EventWish` | Post a new neighborhood wish (rate-limited, coords snapped to ~110 m grid). |
| **M4** | `POST /wishes/{wishId}/support` | Public/Auth | `toggleWishSupport(wishId, guestActorId?)` | Header `X-Pano-Guest-Id?` | `EventWish` | Toggle wish support and extend rolling inactivity expiry (`FR-WSH-2`, `FR-WSH-5`). |
| **M4** | `DELETE /wishes/{wishId}` | Owner/Admin | `deleteWish(wishId, guestActorId?)` | Header `X-Pano-Guest-Id?` | `204 No Content` | Remove a wish created by the current user/guest actor or admin. |

### 2.8 Safety, Reports & Blocks (M2)

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M2** | `POST /reports` | Public/Auth | `submitReport(payload)` | `{ targetType: "event" \| "user", targetId, reason, details? }` | `201 SafetyReport` | Report an event or profile with a reason (`FR-MOD-1`). |
| **M2** | `PUT /blocks/{userId}` | Auth | `blockUser(userId)` | Path: `userId` | `204 No Content` | Mutually block another user (`FR-MOD-2`). |
| **M2** | `DELETE /blocks/{userId}` | Auth | `unblockUser(userId)` | Path: `userId` | `204 No Content` | Remove a user block. |
| **M2** | `GET /me/blocks` | Auth | `listBlockedUsers()` | — | `UserSummary[]` | List accounts currently blocked by the signed-in user. |

### 2.9 Admin Configuration, Seeding & Moderation

| Milestone | Method & Path | Auth | `src/api/` Function | Request Shape | Response Shape | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| **M1** | `POST /admin/niches` | Admin | `adminCreateNiche(payload)` | `NicheUpsertRequest` | `201 Niche` | Create a new niche configuration (`FR-ADM-1`). |
| **M1** | `PATCH /admin/niches/{nicheId}` | Admin | `adminUpdateNiche(nicheId, payload)` | Partial `NicheUpsertRequest` | `Niche` | Edit, toggle `isEnabled`, switch default niche, or toggle `wishesEnabled`. |
| **M1** | `POST /admin/tags` | Admin | `adminCreateTag(payload)` | `{ nicheSlug, name, slug }` | `201 Tag` | Add a tag under a niche (`FR-TAG-1`, `FR-ADM-1`). |
| **M1** | `PATCH /admin/tags/{tagId}` | Admin | `adminUpdateTag(tagId, payload)` | `{ name?, slug?, isActive? }` | `Tag` | Rename, update slug, or retire a tag. |
| **M2** | `GET /admin/reports` | Admin | `adminListReports(status?)` | Query: `status?` (`open` \| `resolved` \| `dismissed`) | `SafetyReport[]` | View moderation report queue (`FR-MOD-3`). |
| **M2** | `POST /admin/reports/{reportId}/resolve` | Admin | `adminResolveReport(reportId, payload)` | `{ action: "dismiss" \| "remove" \| "restore" \| "suspend", note? }` | `SafetyReport` | Resolve report, remove/restore content, or suspend account (`FR-MOD-3`). |
| **M2** | `POST /admin/users/{userId}/status` | Admin | `adminUpdateUserStatus(userId, payload)` | `{ status?: "active" \| "suspended", isVerifiedOrganizer?: boolean }` | `UserProfile` | Suspend/reinstate account or toggle verified organizer badge (`FR-MOD-5`). |
| **M2** | `POST /admin/events` | Admin | `adminSeedEvent(payload)` | `CreateEventRequest & { seededSourceNote }` | `201 EventDetail` | Create event marked `source: "admin_seeded"` for launch seeding (`FR-ADM-2`). |
| **M3** | `GET /admin/analytics` | Admin | `adminGetAnalytics(days?)` | Query: `days?` (default `30`) | `{ eventsCreated, activeUsers, zeroResultSearches[] }` | Basic metrics & empty-search feedback loop (`FR-ADM-3`). |
| **M5** | `POST /tags/suggest` | Auth | `suggestTag(payload)` | `{ nicheId, name }` | `201 Tag` (`approvalStatus: "pending"`) | Organizer suggests a new tag for admin review (`FR-TAG-3`). |

---

## 3. Milestone Counts Summary

- **M0:** 1 endpoint (`/health`)
- **M1:** 18 endpoints (config, tags, areas, auth, profile, media, events CRUD, venues lookup, admin niches/tags)
- **M2:** 9 endpoints (account deletion, reports, blocks, admin mod queue, user status, admin-seeded events)
- **M3:** 12 endpoints (RSVP, save events, venue create/merge, following, notifications, push, analytics)
- **M4:** 6 endpoints (wishes browse/detail/create/support/unback/fulfil)
- **M5 / Later:** 3 endpoints (private RSVP list/decide, tag suggestions)
