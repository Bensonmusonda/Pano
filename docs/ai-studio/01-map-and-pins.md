# Stage 1 Prompt: Map & Pins Foundation

Follow all architecture, `src/api/`, design-token, Anti-pattern, and checklist rules defined in the **Master Prompt** (`00-master-prompt.md`). Build **Stage 1 ONLY**, then stop for confirmation.

## Scope & Files to Create
1. **Design system & shell:**
   - Paste `src/styles/design-tokens.css` verbatim and load `Fraunces` + `DM Sans` from Google Fonts in `index.html`.
   - Set up `src/styles/global.css`, `src/config/env.ts`, `.env.example`, and theme hook (`system` | `light` | `dark` via `data-theme`).
   - Build lightweight reusable primitives in `src/components/ui/` (`Button`, `Skeleton`, `EmptyState`, `Toast`).
2. **Enforced `src/api/` foundation:**
   - `src/api/types.ts`, `src/api/client.ts`, `src/api/config.ts`, `src/api/events.ts`, `src/api/venues.ts`, `src/api/index.ts`.
   - `src/api/mocks/seedLusaka.ts` (active niche `lusaka-makers-tech` + 8 tags, disabled `lusaka-weekend-markets`, 12 Lusaka areas, 10 Lusaka venues, 10 upcoming events + 1 cancelled + 1 past event), `mockStore.ts` (`localStorage` + `~200 ms` delay), and `handlers.ts`.
   - Components must read data strictly through `src/api/` + `@tanstack/react-query`.
3. **Explore Map screen (`/`) — M0 Proof of Map:**
   - Build `src/lib/mapStyle.ts` supporting `pmtiles://` when `VITE_PMTILES_URL` is set, falling back cleanly to key-free OpenFreeMap vector tiles restyled with our light (`#F2EFE9`) and dark (`#1B1F1D`) cartography tokens.
   - Center map on Lusaka (`-15.4167, 28.2833`, zoom `12.2`).
   - Render clickable event pins from `listEvents()`: Eucalyptus (`--map-pin-default`) by default, scaling `1.22×` and turning Laterite Terracotta (`--map-pin-active`) when selected.
   - Enable MapLibre native clustering at `zoom < 13`; show collision-safe short title labels only at `zoom >= 15`.
   - Add a calm floating top brand/area pill (`Pano · Lusaka` + theme quick-toggle icon so I can inspect both light and dark modes immediately) and a bottom-right `Near me` recenter button (`48×48px`) that requests browser geolocation **only** when tapped, showing a friendly notice if denied.
   - Tapping a pin displays a clean borderless peek preview card at the bottom (date/time in `tabular-nums`, title, venue + landmark hint, disabled/placeholder `"Details coming in Stage 2"` row). Tapping empty map space clears selection.
   - Include a minimal `3-tab` bottom nav bar (`Explore`, `Create`, `Profile` — non-Explore tabs show calm stage placeholder text until later stages).

## Acceptance Criteria
- [ ] Lusaka streets, parks, and neighborhoods render cleanly with **zero paid map API keys**.
- [ ] Both Light (`#F7F5F0` / `#F2EFE9`) and Dark (`#161918` / `#1B1F1D`) themes look calm, stepped, and free of pure black or neon glow.
- [ ] Clusters expand smoothly on tap; individual pins highlight in Terracotta and show the peek card on tap.
- [ ] Geolocation permission is NOT requested on page load (only on tapping `Near me`).
- [ ] Zero `fetch()` calls or mock seed imports inside `src/components/` or `src/pages/`.
- [ ] Run the **12-item Design Checklist**, fix violations, list any rule broken, and **STOP for confirmation**.
