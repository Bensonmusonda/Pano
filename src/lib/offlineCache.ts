import type { EventDetail, EventSummary } from '../api/types';

const EVENTS_CACHE_KEY = 'pano_offline_events_cache_v1';
const EVENT_DETAILS_CACHE_KEY = 'pano_offline_event_details_v1';
const OFFLINE_SIM_KEY = 'pano_offline_sim_v1';

interface CachedEventsPayload {
  items: EventSummary[];
  savedAt: string;
}

interface CachedDetailsPayload {
  byId: Record<string, EventDetail>;
  savedAt: string;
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

export function saveEventsOfflineCache(items: EventSummary[]): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readCachedEvents();
    const map = new Map<string, EventSummary>();
    existing.items.forEach((evt) => map.set(evt.id, evt));
    items.forEach((evt) => map.set(evt.id, evt));
    const payload: CachedEventsPayload = {
      items: Array.from(map.values()).slice(0, 80),
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new Event('pano-cache-change'));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveEventDetailOfflineCache(event: EventDetail): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(EVENT_DETAILS_CACHE_KEY);
    const parsed: CachedDetailsPayload = raw
      ? (JSON.parse(raw) as CachedDetailsPayload)
      : { byId: {}, savedAt: new Date().toISOString() };
    parsed.byId[event.id] = event;
    parsed.savedAt = new Date().toISOString();
    window.localStorage.setItem(EVENT_DETAILS_CACHE_KEY, JSON.stringify(parsed));
    window.dispatchEvent(new Event('pano-cache-change'));
  } catch {
    // Ignore storage quota errors
  }
}

export function readCachedEvents(): CachedEventsPayload {
  if (typeof window === 'undefined') return { items: [], savedAt: '' };
  try {
    const raw = window.localStorage.getItem(EVENTS_CACHE_KEY);
    if (!raw) return { items: [], savedAt: '' };
    const parsed = JSON.parse(raw) as CachedEventsPayload;
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return { items: [], savedAt: '' };
  }
}

export function readCachedEventDetail(eventId: string): EventDetail | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(EVENT_DETAILS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CachedDetailsPayload;
      if (parsed.byId?.[eventId]) return parsed.byId[eventId];
    }
    const summary = readCachedEvents().items.find((e) => e.id === eventId);
    if (!summary) return null;
    return {
      ...summary,
      description: 'Cached summary shown while offline. Reconnect to load full details.',
      createdAt: summary.startsAt,
      updatedAt: summary.startsAt,
    };
  } catch {
    return null;
  }
}

export function getOfflineCacheStats(): { count: number; savedAt: string | null } {
  const { items, savedAt } = readCachedEvents();
  return {
    count: items.length,
    savedAt: savedAt || null,
  };
}

export function clearOfflineCache(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(EVENTS_CACHE_KEY);
  window.localStorage.removeItem(EVENT_DETAILS_CACHE_KEY);
  window.dispatchEvent(new Event('pano-cache-change'));
}

export function formatSavedAgo(savedAt: string | null): string {
  if (!savedAt) return 'just now';
  const diffMs = Date.now() - Date.parse(savedAt);
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
