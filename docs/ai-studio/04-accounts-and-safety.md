# Stage 4 Prompt: Accounts, Safety & Admin Niche Config

Keep everything working from Stages 1–3 and strictly obey all rules in the **Master Prompt** (`00-master-prompt.md`). Build **Stage 4**, then perform the full-app Design Checklist audit and stop.

## Scope & Behavior
1. **Authentication (`/auth`, bottom nav hidden):**
   - Replace Stage 3's temporary sign-in helper with the calm `/auth` screen.
   - Default flow: **Email 6-digit OTP** (`requestEmailOtp` → `verifyEmailOtp`, mock code **`123456`**; hint subtly *"Demo mode: use code 123456"* only when `VITE_ENABLE_DEV_CONTROLS === 'true'`). If `isNewUser`, ask for a short `displayName`.
   - Toggle link `"Use password instead"` switches cleanly to `loginWithPassword` / `registerWithPassword`.
   - Support a demo admin email (`admin@pano.zm`, OTP `123456`) so I can test `/admin`.
   - Preserve `returnTo` redirect intent (e.g., tapping `+ Create` while signed out → `/auth` → straight into `/events/new`).
2. **Profile & Organizer Profile (`/profile` and `/users/:userId`):**
   - Wire bottom nav `Profile` tab to `/profile`: shows `72px` avatar (initials on `--color-primary-subtle` if no photo), Display Name, bio, `"Edit profile"` drawer/inline form (`updateCurrentUser`), `"My events"` list (Upcoming / Past / Cancelled), settings gear icon (`→ /settings`), and `"Admin console"` link visible **only** when `user.role === 'admin'`.
   - Build `/users/:userId` showing public organizer bio, hosted upcoming events, and subtle `···` menu (`Report user`, `Block user`).
3. **Settings (`/settings`, bottom nav hidden):**
   - Theme selector (`System` / `Light` / `Dark`, persisted & instant via `data-theme`).
   - Offline cache summary (`"X events saved · Clear cache"`) + mock-only `"Simulate offline mode"` toggle (guarded by `VITE_ENABLE_DEV_CONTROLS`) that displays the calm ochre-honey Offline Banner (`"You're offline — showing events saved just now."`) across Explore and Event Detail.
   - `Blocked users` list with `"Unblock"` button (`listBlockedUsers`, `unblockUser`).
   - `Log out` and destructive `"Delete account"` confirmation modal requiring typing `DELETE` (`deleteAccount`).
4. **Safety — Report & Block (on `/events/:eventId` & `/users/:userId`):**
   - Overflow `···` menu includes `"Report event"` / `"Report user"` → opens compact **Report Modal** (reason radio list + optional details → `submitReport`) with toast: *"Thanks for letting us know. We'll review this within 24 hours."*
   - `"Block organizer"` → confirmation dialog → `blockUser()` immediately hides their events from Explore map & list.
5. **Admin Console (`/admin`, lazy-loaded, `role === 'admin'` only):**
   - **`Tags & Niches` tab (proves data-driven engine):** Add/rename/retire tags under any niche; toggle `lusaka-weekend-markets` enabled/default (`adminUpdateNiche`, `adminCreateTag`, `adminUpdateTag`). Switching the active niche immediately updates Explore tags & copy with zero code changes!
   - **`Reports` tab:** List open reports (`adminListReports`) with `Dismiss`, `Remove content`, or `Restore` actions (`adminResolveReport`).
   - **`Seed event` tab:** Minimal form calling `adminSeedEvent()` with required `seededSourceNote` (e.g., *"Instagram @lusakadev"*).
6. **Full-App Polish & Anti-Pattern Audit:**
   - Remove any temporary Stage 1/3 placeholders.
   - Audit **every route** (`/`, Filter Sheet, Area Picker, `/events/:id`, `/events/new`, `/events/:id/edit`, `/auth`, `/profile`, `/users/:id`, `/settings`, `/admin`) in **both Light and Dark modes** against all 12 Design Checklist items.

## Acceptance Criteria
- [ ] Email OTP (`123456`) and password login work with `returnTo` redirect preservation.
- [ ] Blocking an organizer immediately removes their events from map and list; unblocking restores them.
- [ ] Reporting an event shows up live in `/admin` Reports tab and removing it hides the event.
- [ ] Adding a tag or switching the enabled niche in `/admin` updates Explore immediately with zero code changes.
- [ ] Offline simulation toggle shows a calm, non-alarming cached-data banner in both light and dark modes.
- [ ] Present a final **12-item Design Checklist audit table** covering every screen, fix every issue found, and explicitly report any rule that was broken.
