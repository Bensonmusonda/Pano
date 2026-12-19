# Lusaka OpenStreetMap & Seeded Gazetteer Audit (`SET-4`)

**Milestone:** M0 — Proof of Map  
**Bounding Box:** `28.05, -15.65, 28.60, -15.20` (`maxzoom=15`)  
**Default Framing:** Center `(-15.4167, 28.2833)`, Zoom `12.2`

---

## 1. 12 Core Lusaka Neighborhoods Coverage Checklist

| # | Area (`areas.slug`) | Seeded Center (`lat, lng`) | Zoom | Primary Arterials & Anchors Verified in OSM Vector Layers | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `kabulonga` (Kabulonga) | `-15.4242, 28.3428` | `14.0` | Kabulonga Rd, Bishop Rd, Twin Palm Rd, Centro Kabulonga / Melissa | Verified on road grid |
| 2 | `woodlands` (Woodlands) | `-15.4494, 28.3389` | `14.0` | Independence Ave, Mosi-oa-Tunya Rd, Woodlands Stadium, Pinnacle Mall | Verified on road grid |
| 3 | `longacres` (Longacres) | `-15.4209, 28.3082` | `14.2` | Haile Selassie Ave, Los Angeles Blvd, Alick Nkhata Rd, Longacres Mall | Verified on road grid |
| 4 | `rhodes-park` (Rhodes Park) | `-15.4052, 28.3036` | `14.2` | Addis Ababa Dr, Independence Ave, Great East Rd corridor | Verified on road grid |
| 5 | `roma` (Roma) | `-15.3672, 28.3168` | `13.8` | Zambezi Rd, Mutandwa Rd, Roma Park, Foxdale Court | Verified on road grid |
| 6 | `mass-media` (Mass Media) | `-15.3941, 28.3198` | `14.2` | Alick Nkhata Rd, Thabo Mbeki Rd, Great East Rd, ZNBC, EastPark, Arcades | Verified on road grid |
| 7 | `olympia` (Olympia) | `-15.3821, 28.2995` | `14.0` | Katima Mulilo Rd, Parliament Rd, Mulungushi Village | Verified on road grid |
| 8 | `northmead` (Northmead) | `-15.4008, 28.2921` | `14.2` | Great East Rd, Paseli Rd, Chozi Rd, Northmead Trade Fair / Market | Verified on road grid |
| 9 | `cbd` (CBD) | `-15.4166, 28.2825` | `14.3` | Cairo Rd, Cha Cha Cha Rd, Freedom Way, Church Rd, Levy Junction | Verified on road grid |
| 10 | `showgrounds` (Showgrounds) | `-15.3996, 28.3125` | `14.2` | Great East Rd roundabout, Agricultural Showgrounds, Mulungushi Conference Centre | Verified on road grid |
| 11 | `ibex-hill` (Ibex Hill) | `-15.4227, 28.3688` | `13.8` | Twin Palm Rd, Main St Ibex, US Embassy compound | Verified on road grid |
| 12 | `unza` (UNZA / Great East) | `-15.3919, 28.3324` | `14.0` | Great East Rd, University of Zambia main campus, Goma Lakes (pins clear of water) | Verified on road grid |

---

## 2. 10 Seeded Venues Coordinate & Landmark Verification

| Venue | Area | Coordinates (`lat, lng`) | Geometry Check | Landmark Hint |
| --- | --- | --- | --- | --- |
| BongoHive Consult | Mass Media | `-15.3955, 28.3212` | Building block off Thabo Mbeki Rd / EastPark | Thabo Mbeki Rd, inside EastPark Mall business block, second floor |
| EastPark Mall Piazza | Mass Media | `-15.3961, 28.3227` | Central courtyard polygon south of Great East Rd | Central open courtyard facing the coffee strip, Great East Rd |
| Alliance Française de Lusaka | Longacres | `-15.4234, 28.3087` | South of Alick Nkhata Rd, clear of road centerline | 17 Alick Nkhata Rd, opposite Ministry of Justice annex gate |
| Foxdale Court Courtyard | Roma | `-15.3636, 28.3149` | East side of Zambezi Rd commercial parcel | Zambezi Rd, ground-level courtyard next to the bookshop |
| Manda Hill Centre | Mass Media | `-15.3905, 28.3075` | North of Great East Rd at Manchichi Rd junction | Main atrium near the Great East Rd pedestrian bridge entrance |
| Levy Junction Atrium | CBD | `-15.4086, 28.2827` | Church Rd & Kabelenga Rd parcel | Corner of Church Rd & Kabelenga Rd, ground floor plaza |
| Arcades Shopping Centre | Mass Media | `-15.3966, 28.3279` | South of Great East Rd opposite UNZA | Great East Rd, outdoor walkway beside the craft stalls |
| Mulungushi Conference Centre | Showgrounds | `-15.3971, 28.3112` | Great East Rd / Showgrounds north parcel | Kenneth Kaunda wing, off Great East Rd next to the main roundabout |
| Kabulonga Centro Plaza | Kabulonga | `-15.4264, 28.3441` | Kabulonga Rd retail strip | Kabulonga Rd, upstairs terrace behind the main car park |
| UNZA Confucius Courtyard | UNZA / Great East | `-15.3902, 28.3315` | Dry courtyard north of Goma Lakes on campus | Great East Campus, 100 m east of the main library steps |

---

## 3. Notable Lusaka OSM Observations & Design Mitigations

1. **Inconsistent house/plot numbering off arterial roads:** Secondary residential streets in **Ibex Hill**, **Roma**, and **Woodlands Extension** frequently lack street-number tags and sometimes lack road names in OSM.
   - *Mitigation:* Pano enforces a mandatory `landmarkHint` (`3–240` chars) on every event and indexes `landmark_hint` in both `simple` `tsvector` (Weight B) and `pg_trgm` so searches like `"opposite Manda Hill"` or `"behind Centro"` resolve reliably even without street addresses.
2. **Sub-venue granularity inside shopping plazas:** Malls (**EastPark**, **Manda Hill**, **Levy Junction**, **Foxdale Court**) are mapped as single building/retail polygons in OSM while individual courtyards, business blocks (e.g., BongoHive inside EastPark), and upper terraces are often unmapped as separate POIs.
   - *Mitigation:* Pre-seeded `venues` carry human-written sub-venue entrance hints (`"second floor"`, `"pedestrian bridge entrance"`), and directions deep-link to exact dropped pin `{lat},{lng}` rather than geocoding text addresses.
3. **Colloquial neighborhood aliases vs formal OSM `place=suburb` labels:** Locals search `"Town"` for `CBD`, `"EastPark"` / `"Manda Hill"` for `Mass Media`, and `"Pinnacle"` for `Woodlands`, whereas OSM base tiles label formal suburb centroids (`Luneta`, `Fairview`, `Cathedral Hill`).
   - *Mitigation:* `areas.aliases` and `areas.subtitle` map colloquial Lusaka landmarks directly to neighborhood camera jumps (`GET /api/v1/areas?q=...`).
