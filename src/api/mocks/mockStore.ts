import { ApiError } from '../client';
import type {
  BoundingBox,
  Coordinates,
  DatePreset,
  EventDetail,
  EventSummary,
  ListEventsParams,
} from '../types';
import { createLusakaSeed, type MockDatabase } from './seedLusaka';

const STORAGE_KEY = 'pano_mock_db_v1';
const OFFLINE_SIM_KEY = 'pano_offline_sim_v1';
const MOCK_LATENCY_MS = 200;

export async function simulateLatency(ms = MOCK_LATENCY_MS): Promise<void> {
  if (isOfflineSimulated()) {
    throw new ApiError('You appear to be offline. Showing cached view where available.', 0, 'OFFLINE');
  }
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export function isOfflineSimulated(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(OFFLINE_SIM_KEY) === 'true';
}

export function setOfflineSimulated(offline: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(OFFLINE_SIM_KEY, offline ? 'true' : 'false');
  window.dispatchEvent(new Event('pano-offline-change'));
}

export function loadMockDb(): MockDatabase {
  if (typeof window === 'undefined') {
    return createLusakaSeed();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createLusakaSeed();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as MockDatabase;
    if (!Array.isArray(parsed.events) || !Array.isArray(parsed.niches)) {
      const seeded = createLusakaSeed();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    let mutated = false;
    const freshSeed = createLusakaSeed();
    if (!parsed.users.some((u) => u.email.toLowerCase() === 'admin@pano.zm')) {
      const adminSeed = freshSeed.users.find((u) => u.email === 'admin@pano.zm');
      if (adminSeed) {
        parsed.users.unshift(adminSeed);
        mutated = true;
      }
    }
    for (const seedEvt of freshSeed.events) {
      if (
        seedEvt.nicheSlug === 'lusaka-weekend-markets' &&
        !parsed.events.some((e) => e.id === seedEvt.id) &&
        !(parsed.deletedEventIds ?? []).includes(seedEvt.id)
      ) {
        parsed.events.push(seedEvt);
        mutated = true;
      }
    }
    if (!Array.isArray(parsed.wishes)) {
      parsed.wishes = freshSeed.wishes;
      mutated = true;
    }
    if (mutated) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return createLusakaSeed();
  }
}

export function saveMockDb(db: MockDatabase): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in mock mode
  }
}

export function resetMockDb(): MockDatabase {
  const seeded = createLusakaSeed();
  saveMockDb(seeded);
  return seeded;
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function isInBbox(loc: Coordinates, bbox: BoundingBox): boolean {
  return (
    loc.lng >= bbox.west &&
    loc.lng <= bbox.east &&
    loc.lat >= bbox.south &&
    loc.lat <= bbox.north
  );
}

/**
 * Computes start/end UTC timestamps for Lusaka (Africa/Lusaka = UTC+02:00) date presets.
 */
function getLusakaPresetBounds(preset: DatePreset): { after?: number; before?: number } {
  const CAT_OFFSET_MS = 2 * 60 * 60 * 1000;
  const nowMs = Date.now();
  const catNow = new Date(nowMs + CAT_OFFSET_MS);

  const startOfCatDay = (date: Date): number => {
    const d = new Date(date.getTime());
    d.setUTCHours(0, 0, 0, 0);
    return d.getTime() - CAT_OFFSET_MS;
  };

  if (preset === 'today') {
    const start = startOfCatDay(catNow);
    const end = start + 24 * 60 * 60 * 1000 - 1;
    return { after: start, before: end };
  }

  if (preset === 'this_weekend') {
    const day = catNow.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
    const daysToFri = day === 0 ? -2 : day <= 5 ? 5 - day : -1;
    const friday = new Date(catNow.getTime());
    friday.setUTCDate(friday.getUTCDate() + daysToFri);
    const start = startOfCatDay(friday) + 17 * 60 * 60 * 1000; // Fri 17:00 CAT
    const end = startOfCatDay(friday) + 3 * 24 * 60 * 60 * 1000 - 1; // Sun 23:59 CAT
    return { after: start, before: end };
  }

  return {};
}

export function toEventSummary(event: EventDetail, distanceKm?: number): EventSummary {
  const { description: _desc, createdAt: _c, updatedAt: _u, ...summary } = event;
  return distanceKm !== undefined ? { ...summary, distanceKm } : summary;
}

export function filterMockEvents(db: MockDatabase, params: ListEventsParams): EventSummary[] {
  const nowMs = Date.now();
  const viewerId = db.sessionUserId;
  const blockedIds = new Set<string>();

  if (viewerId) {
    db.blocks.forEach((b) => {
      if (b.blockerId === viewerId) blockedIds.add(b.blockedId);
      if (b.blockedId === viewerId) blockedIds.add(b.blockerId);
    });
  }

  const query = params.q?.trim().toLowerCase() || '';
  const presetBounds =
    params.datePreset && params.datePreset !== 'custom' && params.datePreset !== 'upcoming'
      ? getLusakaPresetBounds(params.datePreset)
      : {};

  const startsAfterMs = params.startsAfter
    ? Date.parse(params.startsAfter)
    : presetBounds.after;
  const endsBeforeMs = params.endsBefore ? Date.parse(params.endsBefore) : presetBounds.before;

  const results: EventSummary[] = [];

  for (const event of db.events) {
    if (event.status === 'removed') continue;
    if (event.status === 'cancelled' && !params.organizerId) continue;
    if (db.deletedEventIds.includes(event.id)) continue;
    if (blockedIds.has(event.organizer.id)) continue;

    // FR-EVT-8: hide past events by default unless includePast is true
    const endsAtMs = Date.parse(event.endsAt);
    const startsAtMs = Date.parse(event.startsAt);
    if (!params.includePast && endsAtMs < nowMs) continue;

    if (params.niche && event.nicheSlug !== params.niche) continue;
    if (params.organizerId && event.organizer.id !== params.organizerId) continue;

    if (params.tagSlugs && params.tagSlugs.length > 0) {
      const eventSlugs = new Set(event.tags.map((t) => t.slug));
      const matchesAny = params.tagSlugs.some((slug) => eventSlugs.has(slug));
      if (!matchesAny) continue;
    }

    if (startsAfterMs !== undefined && !Number.isNaN(startsAfterMs) && endsAtMs < startsAfterMs) {
      continue;
    }
    if (endsBeforeMs !== undefined && !Number.isNaN(endsBeforeMs) && startsAtMs > endsBeforeMs) {
      continue;
    }

    if (params.bbox && !isInBbox(event.location, params.bbox)) continue;

    let distanceKm: number | undefined;
    if (params.lat !== undefined && params.lng !== undefined) {
      distanceKm = haversineKm({ lat: params.lat, lng: params.lng }, event.location);
      if (params.radiusKm !== undefined && distanceKm > params.radiusKm) continue;
    }

    if (query) {
      const haystack = [
        event.title,
        event.venueName,
        event.areaName,
        event.landmarkHint,
        event.organizer.displayName,
        ...event.tags.map((t) => `${t.name} ${t.slug}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) continue;
    }

    results.push(toEventSummary(event, distanceKm));
  }

  results.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return results;
}
