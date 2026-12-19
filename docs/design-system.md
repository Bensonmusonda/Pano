# Design System

**Visual Theme:** *Warm Chalk, Savanna Eucalyptus & Laterite Terracotta*  
**Mood:** Calm, warm, friendly, editorial, neighborhood-first. Feels like a printed city zine pinned to a sunlit noticeboard—never a noisy social feed or a neon tech dashboard.  
**Token files:** [design-tokens.css](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-tokens.css) · [design-tokens.json](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-tokens.json)

---

## 1. Color System & WCAG AA Verification

Most of the interface uses quiet neutral surfaces and dark/warm ink. Color is spent sparingly: **one primary palette** (*Savanna Eucalyptus*) for actions and events, and **one accent palette** (*Laterite Terracotta*) reserved strictly for the active/selected map pin and Wish markers (M4).

### 1.1 Light Mode (`[data-theme="light"]`)

| Role | Color Name | CSS Token | Hex | Usage Note | WCAG Contrast Ratio |
| --- | --- | --- | --- | --- | --- |
| Canvas | Chalk Linen | `--color-bg-canvas` | `#F7F5F0` | Page background behind cards and sheets | — |
| Surface | Warm Paper | `--color-bg-surface` | `#FFFFFF` | Event cards, rows, inputs, bottom sheet | — |
| Subtle Surface | Sand Mist | `--color-bg-subtle` | `#EFECE6` | Inactive chips, filter pills, typographic poster fill | — |
| Muted Surface | Limestone Hover | `--color-bg-muted` | `#E6E1D8` | Hover/pressed state on subtle controls | — |
| Text Primary | Deep Charcoal | `--color-text-primary` | `#1F2321` | Titles, body copy, strong labels | `14.59:1` on canvas · `15.9:1` on surface · `13.49:1` on subtle |
| Text Secondary | Muted Slate | `--color-text-secondary` | `#525854` | Venue names, landmark hints, descriptions | `6.69:1` on canvas · `7.28:1` on surface · `6.18:1` on subtle |
| Text Muted | Stone Grey | `--color-text-muted` | `#666D68` | Timestamps, distance, subtle meta captions | `4.88:1` on canvas · `5.31:1` on surface · `4.51:1` on subtle |
| Border Input | Input Hairline | `--color-border-input` | `#CFC9BE` | `1px` border on text inputs/selects **only** | UI non-text hairline |
| Border Divider | List Divider | `--color-border-divider` | `#E6E1D8` | `1px` internal divider inside grouped lists **only** | Decorative separator |
| **Primary** | Deep Eucalyptus | `--color-primary` | `#3B6255` | Primary button fill (max 1 per screen), default event pins, active nav | `6.51:1` with `#FAF9F6` text · `5.97:1` on map land `#F2EFE9` |
| Primary Hover | Dark Eucalyptus | `--color-primary-hover` | `#2F5045` | Hover/pressed primary button | — |
| Primary Subtle | Eucalyptus Wash | `--color-primary-subtle` | `#E3EDE8` | Selected filter chip fill, subtle callout fill | `7.91:1` with `#2C4C41` text |
| Primary Text | Forest Ink | `--color-primary-text` | `#2C4C41` | Links, active filter labels, text buttons | `8.69:1` on canvas · `7.91:1` on subtle |
| **Accent** | Muted Terracotta | `--color-accent` | `#A8523B` | Selected map pin highlight & Wish markers **only** | `5.07:1` with `#FAF9F6` text · `4.65:1` on map land `#F2EFE9` |
| Accent Subtle | Peach Clay Wash | `--color-accent-subtle` | `#F5E6E0` | Wish badge background, subtle active highlight | `6.89:1` with `#7D3A27` text |
| Accent Text | Burnt Clay Ink | `--color-accent-text` | `#7D3A27` | Wish counts, active selection text label | `6.89:1` on subtle · `6.98:1` (`#8F432E`) on surface |
| Success | Botanical Mint | `--color-success-bg` / `-text` | `#E2F0E8` / `#285943` | Published toast, active status, confirmed RSVP | `6.87:1` |
| Warning | Ochre Honey | `--color-warning-bg` / `-text` | `#F6ECDA` / `#734E17` | Offline banner, expiring wish notice | `6.33:1` |
| Error | Muted Crimson | `--color-error-bg` / `-text` | `#F6E4E4` / `#8C3333` | Cancelled event notice, validation errors, destructive | `6.5:1` |
| Info | Dusty Slate Blue | `--color-info-bg` / `-text` | `#E3ECF2` / `#33536B` | Approximate location notice, seeded source note | `6.77:1` |

### 1.2 Dark Mode (`prefers-color-scheme: dark` & `[data-theme="dark"]`)

Dark mode uses **stepped lightness on slightly olive-tinted charcoal surfaces**—never pure `#000000` black, never bright neon accents, never glowing outlines.

| Role | Color Name | CSS Token | Hex | Usage Note | WCAG Contrast Ratio |
| --- | --- | --- | --- | --- | --- |
| Canvas (L0) | Deep Olive Slate | `--color-bg-canvas` | `#161918` | Base app background | — |
| Surface (L1) | Tinted Charcoal | `--color-bg-surface` | `#1F2321` | Event cards, list groups, inputs | — |
| Elevated (L2) | Stepped Slate | `--color-bg-elevated` | `#282D2A` | Bottom sheet, modals, floating pills, subtle chips | — |
| Muted (L3) | Stepped Hover | `--color-bg-muted` | `#323834` | Hover/pressed fills inside L2 surfaces | — |
| Text Primary | Warm Off-White | `--color-text-primary` | `#ECEAE4` | Headings, body copy | `14.71:1` on L0 · `13.22:1` on L1 · `11.65:1` on L2 |
| Text Secondary | Soft Pebble | `--color-text-secondary` | `#B0B5B1` | Landmark hints, descriptions | `8.51:1` on L0 · `7.64:1` on L1 · `6.73:1` on L2 |
| Text Muted | Ash Mist | `--color-text-muted` | `#949A96` | Timestamps, meta captions | `6.17:1` on L0 · `5.54:1` on L1 · `4.88:1` on L2 |
| Border Input | Dark Input Hairline | `--color-border-input` | `#3D4440` | `1px` input borders **only** | UI non-text hairline |
| Border Divider | Dark List Divider | `--color-border-divider` | `#2C322E` | `1px` list dividers **only** | Decorative separator |
| **Primary** | Softened Sage Pastel | `--color-primary` | `#8DB8A8` | Primary CTA, default event pins, active nav | `7.49:1` with `#14221D` text · `7.58:1` on map land `#1B1F1D` |
| Primary Subtle | Deep Sage Wash | `--color-primary-subtle` | `#22332D` | Selected filter chip background | `7.36:1` with `#A3C9BB` text |
| **Accent** | Softened Clay Pastel | `--color-accent` | `#DFA08E` | Active selected pin, Wish markers **only** | `8.14:1` with `#24130E` text · `7.58:1` on map land `#1B1F1D` |
| Accent Subtle | Deep Clay Wash | `--color-accent-subtle` | `#36231E` | Wish badge background | `8.12:1` with `#E8B4A5` text |
| Success | Night Mint | `--color-success-bg` / `-text` | `#1F3329` / `#9ED1B7` | Toast / confirmation | `7.84:1` |
| Warning | Night Ochre | `--color-warning-bg` / `-text` | `#332A1B` / `#E5C58E` | Offline / expiry notice | `8.54:1` |
| Error | Night Rose | `--color-error-bg` / `-text` | `#362121` / `#E8A8A8` | Errors / destructive | `7.59:1` |
| Info | Night Slate Blue | `--color-info-bg` / `-text` | `#1F2C36` / `#A6C5DC` | Approximate location / seeded note | `7.91:1` |

### 1.3 Basemap Cartography Tokens

| Feature | Light Hex | Dark Hex |
| --- | --- | --- |
| Land / Ground | `#F2EFE9` | `#1B1F1D` |
| Major Roads | `#FFFFFF` | `#313834` |
| Minor Roads | `#E5DFD5` | `#262C29` |
| Parks / Green Space | `#E4ECE5` | `#1E2823` |
| Water | `#D9E6EC` | `#1B262E` |
| Buildings | `#EAE5DC` | `#222724` |
| Labels | `#525854` | `#949A96` |

---

## 2. Typography

Free variable fonts loaded from Google Fonts (`display=swap`):
- **Display & Headings:** **`Fraunces`** (`font-variation-settings: "SOFT" 50, "WONK" 0`) — warm editorial serif with soft terminals that breaks the generic geometric-sans look immediately.
- **Body, Controls & Map UI:** **`DM Sans`** — crisp, friendly, highly legible on mid-range Android screens. Use `font-variant-numeric: tabular-nums` on times, dates, distances, and counts.

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" rel="stylesheet" />
```

| Role | Font Family | Mobile Size | Desktop (`>= 900px`) | Weight | Line Height | Letter Spacing | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `display` | `Fraunces` | `28px` | `34px` | `600` | `1.18` | `-0.02em` | Event Detail hero title, Typographic poster fallback |
| `h1` | `Fraunces` | `24px` | `28px` | `600` | `1.22` | `-0.015em` | Page headers (`Create event`, `Profile`, `Settings`) |
| `h2` | `Fraunces` | `20px` | `22px` | `500` | `1.28` | `-0.01em` | Sheet headers, modal titles, empty state headings |
| `h3` | `DM Sans` | `17px` | `18px` | `600` | `1.32` | `-0.005em` | Event card titles, venue names |
| `body` | `DM Sans` | `15px` | `16px` | `400` | `1.50` | `0em` | Descriptions, landmark hints, body copy |
| `body-sm` | `DM Sans` | `14px` | `14px` | `400` | `1.45` | `0em` | Card metadata, toast text, secondary rows |
| `label` | `DM Sans` | `13px` | `13px` | `500` | `1.25` | `+0.01em` | Buttons, chips, form labels, nav labels |
| `caption` | `DM Sans` | `12px` | `12px` | `400` | `1.35` | `+0.01em` | Distances (`1.4 km`), timestamps, subtle attribution |

---

## 3. Spacing, Radius, Elevation, Icons & Motion

### 3.1 Spacing Scale (4/8 px base)
`4px` (`--space-1`), `8px` (`--space-2`), `12px` (`--space-3`), `16px` (`--space-4`, default screen horizontal margin on mobile), `20px` (`--space-5`), `24px` (`--space-6`, section gap), `32px` (`--space-8`), `40px` (`--space-10`), `48px` (`--space-12`, minimum touch target), `64px` (`--space-16`, bottom nav clearance).

### 3.2 Corner Radius Scale
- `--radius-sm`: `8px` — skeletons, small inline notices, image thumbs inside compact rows.
- `--radius-md`: `12px` — inputs, secondary notices, dropdown menus.
- `--radius-lg`: `16px` — event cards, poster frames, modals on desktop.
- `--radius-xl`: `24px` — bottom sheet top corners, modal sheets on mobile.
- `--radius-pill`: `9999px` — buttons, filter/tag chips, search pill, map floating buttons, avatars.

### 3.3 Elevation Scale
- **Light Mode:** Cards sit on `#F7F5F0` canvas with `#FFFFFF` fill + `--shadow-sm` (resting) or `--shadow-md` (active/floating search pill). Sheets use `--shadow-sheet`. **Zero outer borders on cards.**
- **Dark Mode:** Cards (`#1F2321`) separate from canvas (`#161918`), and sheets/modals/floating controls (`#282D2A`) separate from cards, strictly by **stepped surface lightness** (`--shadow-sm: none`). Subtle dark drop shadow is used only where an element overlaps the map canvas.

### 3.4 Iconography
- **One icon set:** **`lucide-react`**.
- **One stroke weight:** `1.75px` (`strokeLinecap="round"`, `strokeLinejoin="round"`).
- **Sizes:** `16px` (inline metadata), `20px` (buttons, inputs, nav items), `24px` (empty states / sheet header actions only).
- **Meaning rule:** Every icon must clarify an action or key datum (clock, map pin, search, sliders, navigation arrow). Never add decorative icons beside headings or emojis inside buttons/chips.

### 3.5 Motion Scale
- `--duration-fast`: `120ms` — button press, chip toggle, pin scale.
- `--duration-base`: `220ms` — modal fade, tab switch, toast slide.
- `--duration-slow`: `340ms` — bottom sheet snap transitions, gentle map `easeTo`.
- Easings: `--ease-standard` (`cubic-bezier(0.2, 0, 0, 1)`), `--ease-decelerate` (`cubic-bezier(0, 0, 0.2, 1)`), `--ease-spring` (`cubic-bezier(0.22, 1, 0.36, 1)` for bottom sheet only).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` collapses all durations to `0.01ms` and switches MapLibre `flyTo`/`easeTo` to instant `jumpTo`.

---

## 4. Anti-Patterns (Mandatory Gate Checked Against Every Screen)

Every screen in design, AI Studio prototyping, and PR review must reject all of these:

1. **No bordered card boxes:** Do **not** wrap cards, stats, or content sections in `1px solid` outlines. Cards are defined strictly by tonal background difference (`#FFFFFF` on `#F7F5F0` in light; `#1F2321` on `#161918` in dark) and soft low-opacity shadow (light mode only). Borders are permitted **only** on: (a) text inputs/selects, (b) keyboard focus rings, and (c) internal `1px` dividers between list items.
2. **No neon, glow, or bloom:** Zero colored box-shadow glows, zero glowing pins, zero high-saturation electric blues/purples/greens.
3. **No saturated gradients:** Avoid multi-stop bright gradients on headers, buttons, hero banners, or poster fallbacks. Use calm solid pastel fills (`#E3EDE8`, `#F5E6E0`, `#EFECE6`).
4. **No glassmorphism overuse:** Do not blur every panel. Floating map search pill and recenter button may use opaque/96%-solid surface fills with soft shadow (better readability and far faster on mid-range Android GPUs).
5. **No pure black dark mode:** Never use `#000000` or `#050505` with bright saturated accents. Always use stepped tinted surfaces (`#161918` → `#1F2321` → `#282D2A` → `#323834`), softened pastel accents, and warm off-white text (`#ECEAE4`).
6. **No competing accents or multiple primary buttons:** Maximum **one primary filled button per screen**. Everything else is tonal (`--color-bg-subtle`), text, or subtle icon action. Terracotta (`--color-accent`) is reserved for selected map pins and Wishes—never a competing primary CTA.
7. **No decorative icons, badges, or emojis:** No sparkles, fire emojis, waving hands, fake `"Hot"` / `"Trending"` / `"New"` pill badges, or meaningless eyebrow labels above every heading.
8. **No cramped, dense mobile layouts:** Minimum `16px` horizontal screen padding, generous vertical rhythm (`16px`–`24px`), single-column event feed on mobile. Avoid multi-column stat grids or permanent filter chip bars hogging the map.
9. **No lorem ipsum or generic Western placeholders:** Sample data must be authentic to Lusaka (e.g., *BongoHive Consult*, *EastPark Mall Piazza*, *Alliance Française de Lusaka*, *Foxdale Court*, *Kabulonga*, *Longacres*, *Thabo Mbeki Rd*).

---

## 5. Component Inventory (16 Component Groups / All 17 Named Items)

All interactive controls enforce a minimum `48×48px` hit target on mobile (smaller visuals use transparent padding).

| Component | Anatomy | States | Usage Rules |
| --- | --- | --- | --- |
| **1. Buttons** | Pill container (`48px` height), optional `20px` Lucide icon + concise `DM Sans` 500 label. Variants: `Primary` (solid eucalyptus), `Secondary` (tonal `--color-bg-subtle`), `Ghost` (transparent), `Destructive` (error pastel fill + error ink). | `default`, `hover` (darken / L3 step), `pressed` (`scale(0.98)`), `focus` (`2px` solid `--color-border-focus` + `2px` offset), `disabled` (`45%` opacity, no pointer), `loading` (inline `16px` spinner replacing icon, keeps width), `error` (retry label), `empty` (N/A) | Max **1 Primary button per screen**. Never use full-saturation red for delete; use `--color-error-bg` + `--color-error-text`. |
| **2. Inputs** | Optional top `label` (`13px` 500), field (`48px` height, `--radius-md`, `1px solid --color-border-input`, `--color-bg-surface`), optional helper/error line below. Supports text, textarea, select, date/time. | `default`, `hover` (muted border darken), `pressed` (same as focus), `focus` (`--color-border-focus` + `2px` soft ring), `disabled` (`--color-bg-subtle` fill, muted text), `loading` (trailing spinner), `error` (border `#8C3333` / `#E8A8A8` + helper text), `empty` (placeholder in `--color-text-muted`) | Only place where outer `1px` borders are standard. Prefer explicit date/time native pickers on mobile Android. |
| **3. Tag Chips** | Pill (`36px` visual / `48px` tap zone), `13px` 500 text, no decorative icon. Active chips toggle fill to `--color-primary-subtle` + `--color-primary-text`. | `default` (`--color-bg-subtle`), `hover` (`--color-bg-muted`), `pressed` (`scale(0.97)`), `focus` (`2px` focus ring), `disabled` (`45%`), `loading` (skeleton pill), `error` (N/A), `empty` (hidden when niche has 0 tags) | Display max **2 tags** on an event card; remaining tags show on Event Detail. Chips live inside Filter Sheet or Create Wizard—never permanently stacked over the map. |
| **4. Event Card (Poster-Forward)** | Rounded `--radius-lg`, `--color-bg-surface` (**no border**), `--shadow-sm` (light mode). Top `16:10` image frame with `aspect-ratio` lock (when no flyer uploaded: **Typographic Poster** using `Fraunces` title on calm pastel fill `#E3EDE8`, `#F5E6E0`, or `#EFECE6`). Below: Date/time (`tabular-nums`), Title (`h3`), Venue + short landmark hint (`body-sm`, 1 line ellipsis), 1–2 muted tags. | `default`, `hover` (`--shadow-md` light / subtle L2 lift dark), `pressed` (`scale(0.99)`), `focus` (ring around card), `selected` (linked to active map pin: subtle eucalyptus left accent bar or tinted wash—no heavy outline), `disabled` (cancelled: `65%` opacity + `"Cancelled"` semantic error pill), `loading` (Skeleton card), `error` (image fallback switches to Typographic Poster), `empty` (N/A) | One clear tap target navigates to Event Detail (or selects pin in peek preview). Never cram action buttons, RSVP counters, or share icons onto the list card in M1. |
| **5. Venue Row** | Horizontal row (`min 56px`), leading `20px` `MapPin` icon in circular `--color-bg-subtle` (`36px`), Venue name (`h3` / `15px` 600), single-line `landmarkHint` (`body-sm`, `--color-text-secondary`), optional trailing check (`selected`) or `ChevronRight`. | `default`, `hover` (`--color-bg-subtle`), `pressed`, `focus`, `disabled`, `loading` (2-line skeleton row), `error` (fallback `"Custom pin location"`), `empty` (prompt to drop custom pin) | Internal separation via `1px solid --color-border-divider` between rows only. Used on Event Detail and Create Step 2. |
| **6. Bottom Sheet** | Top corners `--radius-xl`, `--color-bg-elevated`, `--shadow-sheet`, centered drag handle (`36×4px` pill in `--color-border-input`), optional compact header count (`"8 events nearby"`), scrollable body. Snaps: **Peek (`18%`)**, **Half (`48%`)**, **Expanded (`92%`)**. | `default` (resting at snap), `hover` (handle darkens slightly), `pressed` (dragging, no CSS transition), `focus` (accessible handle button cycles snaps via keyboard), `disabled` (N/A), `loading` (count skeleton + 3 card skeletons), `error` (inline calm retry message), `empty` (Empty State component inside sheet) | Never shows permanent chips or heavy headers blocking the map in Peek state. |
| **7. Map Pin & Cluster** | **Event Pin:** `28px` teardrop/circle in `--map-pin-default` (`#3B6255` light / `#8DB8A8` dark) with `2.5px` `--map-pin-halo`, `--shadow-pin`, subtle inner dot. **Active Pin:** Scales `1.22×`, switches fill to `--map-pin-active` (`#A8523B` / `#DFA08E`), raises z-index. **Cluster Badge:** `36–44px` pill/circle in `--color-primary` with `tabular-nums` count in `--color-on-primary`. | `default`, `hover` (`scale(1.1)` desktop), `pressed` (`scale(0.95)`), `focus` (halo focus ring on accessible button pin), `selected` (Terracotta active state), `disabled` (N/A), `loading` (map keeps previous pins at `70%` opacity while panning query runs), `error` (toast), `empty` (zero pins rendered) | Labels appear only at `zoom >= 15` with MapLibre collision detection so text never overlaps. Clusters expand on tap. |
| **8. Wish Marker (M4)** | Visually distinct from solid Event Pins: **dashed ring** (`2px dashed --map-wish-stroke`) + translucent area circle (`--map-wish-fill`) scaling to `radius_meters`, with center `24px` hollow circle holding supporter count (`tabular-nums`). | `default`, `hover`, `pressed`, `focus`, `selected` (solidified `--color-accent` border), `disabled` (expired, muted), `loading`, `error`, `empty` | Never use solid eucalyptus fills for wishes—users must tell events (confirmed) apart from wishes (requested) at a glance. |
| **9. Filter Bar** | Single compact floating pill (`48px` height, `--radius-pill`, `--color-bg-elevated`, `--shadow-md`, **no border**) sitting at top of map. Contains: `Search` icon + input trigger (`"Search Lusaka events or landmarks"`), `1px` vertical divider, and `SlidersHorizontal` Filter icon button (shows subtle numeric count dot when filters are active). | `default`, `hover`, `pressed`, `focus` (`2px` focus ring), `active` (dot badge on filter icon when `> 0` filters applied), `disabled`, `loading` (subtle spinner in search slot), `error`, `empty` | **Rule:** Filter chips never live permanently below the search bar. All tag/date/radius filters live inside the dedicated **Filter Sheet**. |
| **10. Navigation Bar** | **Mobile:** Fixed bottom bar (`64px` + safe area), `--color-bg-surface`, top `1px` divider only (`--color-border-divider`). 3 items in M1: `Explore` (`Compass`), `Create` (`PlusCircle`), `Profile` (`User`). (`Wishes` added as 4th item only when `wishesEnabled === true` in M4.) **Desktop (`>= 900px`):** Compact vertical icon rail or slim top header inside the `400px` side pane. | `default` (`--color-text-muted`), `hover` (`--color-text-primary`), `pressed`, `focus`, `active` (`--color-primary-text` + soft `--color-primary-subtle` pill behind icon), `disabled` (N/A), `loading` (N/A), `error` (N/A), `empty` (N/A) | Hidden on focused sub-pages (`/events/:id`, `/events/new`, `/auth`, `/settings`) so users stay focused on one task. |
| **11. Modal / Dialog** | Scrim (`--color-bg-scrim`), surface `--color-bg-elevated`, `--radius-xl` (mobile bottom sheet) / `--radius-lg` (desktop centered, max `440px`), `--shadow-lg`, **no border**. Title (`h2`), concise 1–2 sentence body, Cancel (`Ghost`/`Secondary`) + max 1 Confirm (`Primary` or `Destructive`). | `default` (open), `loading` (confirm button spinner, backdrop locked), `error` (inline semantic banner above buttons), `focus` (focus trapped; `Esc` closes), `hover`/`pressed`/`disabled` on controls | Use sparingly for confirmations (Cancel event, Delete event, Block user) and compact Report form. Multi-step flows always use dedicated pages. |
| **12. Toast** | Floating pill/bar (`--radius-md`, `--color-text-primary` dark surface with `--color-text-inverse` ink, or semantic pastel fill for errors), `max-width: 90vw`, positioned above bottom nav. Auto-dismiss `4s` (errors persist until dismissed). | `default` (info/success), `error` (error bg/text + dismiss icon), `hover` (pauses timer), `focus` (accessible `role="status"` / `aria-live="polite"`), `empty`/`loading`/`disabled` (N/A) | Never stack more than 1 visible toast. Keep copy under 8 words (*"Event published to Lusaka map"*). |
| **13. Skeleton Loader** | Calm pulse (`1.4s` ease-in-out between `--color-bg-subtle` and `--color-bg-muted`, static under `prefers-reduced-motion`). Matches exact geometry of Event Card, Venue Row, or Detail Hero to guarantee `0` CLS. | `loading` (only active state), static fallback for reduced motion | Never show bare spinning full-screen circles for lists or detail pages. |
| **14. Empty State** | Centered vertical block with generous padding (`32px`), one `24px` muted Lucide icon inside soft `56px` `--color-bg-subtle` circle, `h2` heading, 1-sentence helpful suggestion, and max 1 subtle action (`"Reset filters"` or `"Create an event"`). | `empty` (only state), `default`/`hover`/`focus` on recovery button | Tone is calm and intentional—never show blank white space or guilt-tripping copy when Lusaka has few events in a zoomed view. |
| **15. Avatar** | Circular `--radius-pill` (`32px` inline, `48px` card/row, `72px` profile). Photo with `object-fit: cover` **or** initials on `--color-primary-subtle` with `--color-primary-text` (no bright random rainbow circles). | `default`, `loading` (`--color-bg-subtle` circle), `error` (graceful fallback to initials), `hover`/`focus` (when clickable to organizer profile) | Verified organizers (M3) get a single crisp `16px` `BadgeCheck` icon next to their name—not stamped across their avatar photo. |
| **16. List Item** | `min 56px` row inside Settings, Profile, Admin, or Area Picker. Optional leading icon (`20px`), primary label (`body`), optional single subtitle (`body-sm`, `--color-text-secondary`), trailing control (`Switch`, `ChevronRight`, or status text). Separated internally by `1px solid --color-border-divider`. | `default`, `hover` (`--color-bg-subtle`), `pressed` (`--color-bg-muted`), `focus` (inset focus ring), `disabled` (`45%`), `loading` (skeleton row), `error` (inline message), `empty` (Empty State) | Group items directly on `--color-bg-surface` sheet separated by whitespace/dividers—never wrap each row in its own bordered box. |

---

## 6. Developer Screen Acceptance Checklist

Run all 12 checks before accepting any generated or coded screen:

- [ ] **1. Single purpose:** Can I state this screen's one purpose in five words?
- [ ] **2. One primary CTA:** Is there at most **one** filled `--color-primary` button visible on the screen?
- [ ] **3. No bordered cards:** Are all cards and panels defined by tonal surface + soft shadow (light) or stepped lightness (dark), with `border` used only on inputs, focus rings, and list dividers?
- [ ] **4. Quiet color usage:** Is most of the screen neutral surfaces/ink, with Terracotta reserved solely for active pins or Wishes?
- [ ] **5. Authentic dark mode:** Is dark mode free of `#000000`, neon accents, and glow shadows, using `#161918` → `#1F2321` → `#282D2A`?
- [ ] **6. WCAG AA contrast:** Do all visible text elements meet `>= 4.5:1` contrast (checked against the token tables in §1)?
- [ ] **7. Correct font pairing:** Are headings in `Fraunces` and UI/body/dates in `DM Sans` (with `tabular-nums` on times/counts)?
- [ ] **8. No decorative clutter:** Are there zero meaningless emojis, sparkles, fake badges, or decorative heading icons?
- [ ] **9. Generous mobile rhythm:** Is there `>= 16px` horizontal padding, clean single-column layout, and zero permanent filter-chip clutter on the map?
- [ ] **10. Lusaka realism:** Are all sample events, venues, landmarks, and areas authentic to Lusaka (no lorem ipsum)?
- [ ] **11. Touch & states covered:** Are touch targets `>= 48×48px`, and are `loading` (skeleton), `empty`, `error`, and `offline` states designed?
- [ ] **12. Token purity:** Are zero hardcoded hex values used in component styles (only `var(--...)` tokens from `design-tokens.css`)?


---

## Revision Log — v1.1 (Updated After Stage 1 AI Studio Review)

The following decisions supersede earlier Savanna Eucalyptus / Fraunces / Lucide / poster-list notes above and are reflected verbatim in [design-tokens.css](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-tokens.css) and [design-tokens.json](file:///D:/Projects/Local%20Events%20Map%20Platform/docs/design-tokens.json):

- **Light mode:** Pure white canvas/surface/elevated (`#FFFFFF`) with crisp neutral gray subtle (`#F4F4F5`) and dividers (`#EBEBEB`) — replaces warm sepia/linen. Text: `#171717` (`17.93:1`), `#52525B` (`7.73:1`), `#71717A` (`4.83:1` on white).
- **Dark mode:** Pure neutral grays with zero olive/green tint and zero `#000000` (`#141414` → `#1C1C1C` → `#252525` → `#303030`, dividers `#2C2C2C`, inputs `#3D3D3D`, text `#EFEFEF` / `#B5B5B5` / `#949494`). Map dark land `#191919`, major roads `#333333`, minor `#242424`, parks `#202020`, water `#1E2429`, labels `#949494`.
- **Primary / Accent:** Muted pastel red (shifted slightly redder from pink):
  - Light: `#C94A4A` (hover `#B33E3E`, on-primary `#FFFFFF` `4.6:1`, subtle `#FBECEC`, text `#9E2F2F` `7.24:1` on white), active map pin `#7F1D1D`.
  - Dark: `#E27A7A` (hover `#EA9191`, on-primary `#141414` **`6.4:1`**, subtle `#332020`, text `#E88A8A` `6.84:1` on `#1C1C1C`, map pin `6.11:1`), active map pin `#F5B4B4`.
- **Typography:** Single clean sans-serif throughout — **`Plus Jakarta Sans`** (weights `400`, `500`, `600`, `700`; closest free Google Font to Google Sans), replacing `Fraunces` + `DM Sans`. Keep `tabular-nums` on dates, times, and counts.
- **Icons:** **Basil Icons** (`@iconify/react` + `@iconify-json/basil` bundled locally so zero icons fail to load from CDN).
- **Navbar:** Icons-only on **both** mobile and desktop (`Explore`, `Create`, `Profile`, `Theme Toggle`). Show labels as tooltips on hover/focus/long-press with `aria-label` on every button.
- **Event List vs Map Click Preview vs Detail Pane:**
  - **List rows:** Flat, full-width, zero card background/shadow/margin, separated only by a `1px` bottom divider (`--color-border-divider`). Line 1: Event title. Line 2: Small `15px` `basil:location-outline` + venue/area (left) and small `15px` `basil:clock-outline` + time (`tabular-nums`, right).
  - **Map pin click:** Opens a compact **square** floating preview card (`aspect-ratio: 1/1`, `~176–200px`, close button) on the map above the sheet.
  - **Clicking the square preview card or a list row:** Renders full event details **edge-to-edge directly inside the expanded bottom sheet (mobile) / left side pane (desktop)** — never as a nested card — with a `← Back to list` header.
- **Scrollable bottom sheet:** Flex column (`overflow: hidden`) with drag handlers bound **only** to the handle/header bar; scrollable list/detail body uses `flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; touch-action: pan-y;`.

---

## Revision Log — v1.2 (Shipped Pano Vibrant Yellow & 3×10 Appearance System)

Synchronized from the Google AI Studio export into [design-tokens.css](file:///D:/Projects/Pano/docs/design-tokens.css), [design-tokens.json](file:///D:/Projects/Pano/docs/design-tokens.json), and [AppearanceContext.tsx](file:///D:/Projects/Pano/src/state/AppearanceContext.tsx):

- **Brand Default — Vibrant Yellow:**
  - **Light mode:** `--color-primary: #FACC15` (hover `#EAB308`, `--color-on-primary: #171717` at **`11.45:1`** contrast, subtle `#FEFCE8`, `--color-primary-text: #856200` at `5.62:1` on white), active map pin & Wish accent `--color-accent: #A16207` (`#FFFFFF` on-accent `4.91:1`), default map pin `#EAB308` with white halo `#FFFFFF` and charcoal ring `#171717`.
  - **Dark mode:** `--color-primary: #FDE047` (hover `#FEF08A`, `--color-on-primary: #141414` at **`13.92:1`** contrast, subtle `#342E13`, `--color-primary-text: #FEF08A`), active pin `--color-accent: #FEF9C3`, surfaces `#141414` → `#1C1C1C` → `#252525` → `#303030`.
  - **Brand Mark:** Elevated 3/4 perspective marigold-yellow `"P"` road loop with an upright dark charcoal (`#171717`) teardrop location pin rising from the loop center (shipped in `public/pwa-*.png`, `apple-touch-icon.png`, and `favicon.ico`).
- **3 × 10 Customizable Accent Spectrum (`/settings/appearance`):**
  - Users can switch across **3 palette families × 10 WCAG-checked swatches** (`30` total accents) persisted in `localStorage` (`pano_appearance_v2`) and applied pre-paint in `index.html` via `data-accent="<id>"` and `data-resolved-theme="light|dark"`:
    1. **Pastel (`10`):** `pastel-rose`, `pastel-coral`, `pastel-ochre`, `pastel-yellow`, `pastel-olive`, `pastel-sage`, `pastel-teal`, `pastel-sky`, `pastel-lavender`, `pastel-plum`.
    2. **Vibrant (`10`):** `vibrant-crimson`, `vibrant-orange`, `vibrant-gold`, `vibrant-yellow` *(default)*, `vibrant-lime`, `vibrant-emerald`, `vibrant-cyan`, `vibrant-cobalt`, `vibrant-violet`, `vibrant-magenta`.
    3. **Grayscale (`10`):** `grayscale-ink`, `grayscale-charcoal`, `grayscale-graphite`, `grayscale-pewter`, `grayscale-slate`, `grayscale-steel`, `grayscale-ash`, `grayscale-warm`, `grayscale-stone`, `grayscale-espresso`.
- **Ergonomic & Accessibility Controls (`/settings/appearance`):**
  - **Font scale (`data-font-scale`):** `compact` (`14.5px`), `default` (`16px`), `large` (`18px`), `xlarge` (`20px`).
  - **Corner geometry (`data-radius`):** `sharp` (`4/6/10/14px`), `default` (`8/12/16/24px`), `soft` (`12/16/22/28px`).
  - **List density (`data-density`):** `comfortable` (`1rem` row padding, `68px` date/thumb tile) vs `compact` (`0.6875rem` row padding, `54px` tile).
  - **Explicit reduced motion (`data-motion="reduce"`):** Collapses `--duration-fast/base/slow` to `0.01ms` independently of OS `prefers-reduced-motion`.
- **Navigation & List Refinements:**
  - 4-destination primary navigation (`Explore`, `Saved`, `Create`, `Profile`), plus floating `Jump to area` pill over the map and compact date-badge + bookmark toggle on event rows.
