const CAT_OFFSET_MS = 2 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats a UTC Date (or ms timestamp) into a `YYYY-MM-DDTHH:mm` string
 * representing wall-clock time in Africa/Lusaka (CAT, UTC+02:00).
 */
export function msToCatLocalInput(ms: number): string {
  const cat = new Date(ms + CAT_OFFSET_MS);
  const y = cat.getUTCFullYear();
  const m = pad2(cat.getUTCMonth() + 1);
  const d = pad2(cat.getUTCDate());
  const hh = pad2(cat.getUTCHours());
  const mm = pad2(cat.getUTCMinutes());
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function isoToCatLocalInput(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return getDefaultEventTimePair().startLocal;
  return msToCatLocalInput(ms);
}

/**
 * Converts a `YYYY-MM-DDTHH:mm` wall-clock Africa/Lusaka input into an ISO-8601 string with +02:00 offset.
 */
export function catLocalInputToIso(localValue: string): string {
  if (!localValue) return '';
  return `${localValue}:00+02:00`;
}

export function addHoursToCatLocal(localValue: string, hours: number): string {
  const iso = catLocalInputToIso(localValue);
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return localValue;
  return msToCatLocalInput(ms + hours * 60 * 60 * 1000);
}

/**
 * Returns a sensible upcoming default pair in CAT (tomorrow at 17:00 – 19:00 CAT).
 */
export function getDefaultEventTimePair(): { startLocal: string; endLocal: string } {
  const nowCat = new Date(Date.now() + CAT_OFFSET_MS);
  const tomorrow = new Date(nowCat.getTime());
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(17, 0, 0, 0);
  const startMs = tomorrow.getTime() - CAT_OFFSET_MS;
  const endMs = startMs + 2 * 60 * 60 * 1000;
  return {
    startLocal: msToCatLocalInput(startMs),
    endLocal: msToCatLocalInput(endMs),
  };
}
