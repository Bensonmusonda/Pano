# Stage 3 Prompt: Create & Edit Event Flow

Keep everything working from Stages 1–2 and strictly obey all rules in the **Master Prompt** (`00-master-prompt.md`). Build **Stage 3 ONLY**, then stop for confirmation.

## Scope & Behavior
1. **3-Step Create Event Wizard (`/events/new`, bottom nav hidden):**
   - **Draft protection:** Save in-progress fields in `sessionStorage` so navigating back or reloading never loses work.
   - **Mock auth guard:** If no mock session exists yet, allow browsing the wizard OR gently prompt a quick sign-in notice pointing to `/auth` (Stage 4 completes full `/auth`; for Stage 3, include a minimal sign-in fallback button or auto-prompt clearly into a demo session helper inside `AuthContext` only when `VITE_USE_MOCK_API=true`—cleanly replaced by `/auth` in Stage 4).
   - **Step 1 of 3 — Basics (`"Next: Location"`):** Title (`3–100` chars), Start date/time & End date/time (`Africa/Lusaka` CAT; End defaults to `Start + 2h`, validated `end > start`), Topic tag chips (`1–5` from `getAppConfig()`), Short description (`10–3000` chars).
   - **Step 2 of 3 — Place & Landmark (`"Next: Flyer & preview"`):** Optional searchable dropdown over seeded Lusaka venues (`searchVenues()`)—selecting a venue snaps the pin and pre-fills `landmarkHint`—plus an interactive draggable **Pin-Drop Map** (fixed calm center reticle; pan Lusaka map underneath to place pin accurately). Required **`Landmark hint`** input with helper: *"Street numbers can be hard to find — mention a gate, shop, or nearby landmark."*
   - **Step 3 of 3 — Flyer & Publish (`"Publish event"`):** Optional image picker wired to `src/lib/imageCompress.ts` (resizes on Canvas to max `1400 px` WebP q0.80, shows live preview + compressed KB size, e.g., `"Ready · 142 KB"`) and calls `uploadMedia()`. Show a live **Event Card preview** (matching Stage 2 Typographic Poster when no flyer is chosen) + single primary `"Publish event"` button calling `createEvent()`.
   - On success: redirect to `/events/:newEventId` with confirmation toast (`"Event published to Lusaka map"`).
2. **Edit, Cancel & Delete Event (`/events/:eventId/edit`):**
   - Show `"Edit event"` inside the `···` overflow menu on Event Detail when `event.canEdit === true`.
   - Pre-fill editable form (Basics, Map Pin & Landmark Hint, Flyer replacement), primary button `"Save changes"` calling `updateEvent()`.
   - Separate quiet destructive section below a `1px` divider:
     - `"Cancel event"` → confirmation modal explaining the link remains reachable with a `"Cancelled"` banner → calls `cancelEvent()`.
     - `"Delete permanently"` → confirmation modal → calls `deleteEvent()` and navigates back to `/`.
3. **Wire Bottom Nav `+ Create` tab** to `/events/new`.

## Acceptance Criteria
- [ ] Wizard is cleanly split into 3 focused steps—never one long scrolling form—with max **1 primary button** per step.
- [ ] Selecting a seeded venue (e.g. *Foxdale Court Courtyard*) OR panning the map places an accurate pin and requires a landmark hint.
- [ ] Uploading a photo compresses it in-browser via Canvas, previews it immediately, and persists the new event across page reloads (`localStorage` mock store).
- [ ] Newly created event appears immediately on the Lusaka map, bottom sheet, and search results.
- [ ] Editing, cancelling (shows `"Cancelled"` banner, leaves default map), and deleting (returns 404) all work end-to-end.
- [ ] Run the **12-item Design Checklist**, fix violations, list any rule broken, and **STOP for confirmation**.
