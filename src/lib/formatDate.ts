const DEFAULT_TZ = 'Africa/Lusaka';

export function formatEventShortDate(iso: string, timezone = DEFAULT_TZ): string {
  const date = new Date(iso);
  const dayPart = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  return `${dayPart} · ${timePart}`;
}

export function formatEventCompactTime(iso: string, timezone = DEFAULT_TZ): string {
  const date = new Date(iso);
  const weekday = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    weekday: 'short',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  return `${weekday} ${timePart}`;
}

export function formatEventTimeRange(
  startsAt: string,
  endsAt: string,
  timezone = DEFAULT_TZ,
): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);

  const datePart = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(start);

  const timeFmt = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return `${datePart} · ${timeFmt.format(start)} – ${timeFmt.format(end)} CAT`;
}

export function formatDistanceKm(distanceKm?: number): string | null {
  if (distanceKm === undefined || !Number.isFinite(distanceKm)) return null;
  if (distanceKm < 1) {
    return `${Math.max(100, Math.round((distanceKm * 1000) / 50) * 50)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function formatEventDateBadge(
  iso: string,
  timezone = DEFAULT_TZ,
): { month: string; day: string } {
  const date = new Date(iso);
  const month = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    month: 'short',
  })
    .format(date)
    .toUpperCase();
  const day = new Intl.DateTimeFormat('en-ZM', {
    timeZone: timezone,
    day: 'numeric',
  }).format(date);

  return { month, day };
}

