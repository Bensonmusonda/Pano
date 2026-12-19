# Stage 2 Prompt: Event Browse, Filters & Detail

Keep everything working from Stage 1 and strictly obey all rules in the **Master Prompt** (`00-master-prompt.md`). Build **Stage 2 ONLY**, then stop for confirmation.

## Scope & Behavior
1. **3-Snap Bottom Sheet & Desktop Split-Pane (`/`):**
   - Replace the static Stage 1 peek bar with a draggable **Bottom Sheet** (`Peek 18%`, `Half 48%` default, `Expanded 92%`) with `--radius-xl`, `--color-bg-elevated`, `--shadow-sheet`, centered drag handle (keyboard-accessible button cycling snaps), and count header (`"8 events near Lusaka"`).
   - Sync MapLibre `padding.bottom` with the sheet height in `Half` mode so selected pins remain visible above the sheet.
   - On desktop (`>= 900px`), render a `400px` left feed pane paired with the full-height right map canvas.
   - **Bidirectional sync:** Map `moveend` debounced `400 ms` calls `listEvents({ bbox, ... })` (keeping previous pins softly dimmed at `70%` while loading). Tapping a card highlights its pin in Terracotta and gently pans if off-screen. Tapping a pin scrolls the matching card into view.
2. **Poster-Forward Event Card (NO Borders):**
   - Borderless `--color-bg-surface` card with `--shadow-sm` (light) / tonal L1 lift (dark).
   - `16:10` image frame with `aspect-ratio` lock. When `thumbUrl` is null, render a calm **Typographic Poster** using `Fraunces` title on solid pastel fills (`#E3EDE8`, `#F5E6E0`, or `#EFECE6` — zero saturated gradients).
   - Below poster: Date/time (`Africa/Lusaka`, `tabular-nums`), Title (`h3`), Venue + single-line landmark hint, max 2 muted tag chips.
   - Hide past events (`endsAt < now()`) by default. Cancelled events show muted styling + `"Cancelled"` semantic error notice if opened directly.
3. **Compact Search Pill + Dedicated Filter Sheet + Area Picker Sheet:**
   - Top floating pill: `Search events or landmarks` + `1px` vertical divider + `SlidersHorizontal` Filter icon button (with numeric count dot when active). **Zero permanent filter chip rows over the map.**
   - Typing searches `title`, `tag`, `venueName`, and `landmarkHint` via `listEvents({ q })`.
   - **Filter Sheet (`S2`):** Date presets (`Upcoming`, `Today`, `This weekend`, `Custom`), Distance radius (`3 km`, `5 km`, `15 km`, `30 km`), niche tag chips loaded from `getAppConfig()`, `"Clear all"`, and single primary button `"Show X events"`.
   - **Area Picker Sheet (`S3`):** Triggered by a subtle `"Jump to area"` button next to search/recenter; searches `searchAreas(q)` across Lusaka neighborhoods + `"Use my current location"` row.
4. **Dedicated Event Detail Page (`/events/:eventId`):**
   - Hide bottom nav; top `← Back` + subtle `···` menu (Share link copies URL + toast).
   - Full `16:10` cover/typographic poster, Cancelled banner (if cancelled), `Fraunces` Display title, Date/time in CAT, Venue Row highlighting **`landmarkHint`**, **single primary button** `"Get directions"` (Google Maps deep-link `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}`), secondary quiet links for Waze & `geo:{lat},{lng}`, compact mini static-feel map preview, Description, all tags, and Organizer row.
   - Include skeleton loader, calm 404 (`"This event isn't available anymore"`), and error retry states.

## Acceptance Criteria
- [ ] Bottom sheet snaps cleanly (`Peek`, `Half`, `Expanded`) and stays smoothly synced with pins and `moveend`.
- [ ] Zero permanent filter chips clutter the map; Filter Sheet applies date/radius/tags and updates map + list together.
- [ ] Searching `"EastPark"`, `"opposite"`, or `"Kabulonga"` matches by venue/landmark/area.
- [ ] Cards have **zero outer borders** and use typographic poster fallbacks cleanly with zero broken images.
- [ ] `/events/:eventId` opens cleanly with working `"Get directions"` deep-link and max 1 primary button.
- [ ] Run the **12-item Design Checklist**, fix violations, list any rule broken, and **STOP for confirmation**.
