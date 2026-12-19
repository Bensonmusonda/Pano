import { apiRequest, getMockHandlers, isMockMode } from './client';
import type {
  CreateEventPayload,
  EventDetail,
  EventSummary,
  ListEventsParams,
  PaginatedEvents,
  UpdateEventPayload,
} from './types';

export async function listEvents(params: ListEventsParams = {}): Promise<PaginatedEvents> {
  if (isMockMode()) return (await getMockHandlers()).listEvents(params);
  const bboxParam = params.bbox
    ? `${params.bbox.west},${params.bbox.south},${params.bbox.east},${params.bbox.north}`
    : undefined;
  return apiRequest<PaginatedEvents>('/events', {
    query: {
      bbox: bboxParam,
      lat: params.lat,
      lng: params.lng,
      radiusKm: params.radiusKm,
      niche: params.niche,
      tagSlugs: params.tagSlugs,
      datePreset: params.datePreset,
      startsAfter: params.startsAfter,
      endsBefore: params.endsBefore,
      q: params.q,
      includePast: params.includePast,
      organizerId: params.organizerId,
      cursor: params.cursor,
      limit: params.limit,
    },
  });
}

export async function getEventsByIds(eventIds: string[]): Promise<EventSummary[]> {
  if (isMockMode()) return (await getMockHandlers()).getEventsByIds(eventIds);
  if (eventIds.length === 0) return [];
  return apiRequest<EventSummary[]>('/events/batch', {
    query: { ids: eventIds },
  });
}

export async function getEvent(eventId: string): Promise<EventDetail> {
  if (isMockMode()) return (await getMockHandlers()).getEvent(eventId);
  return apiRequest<EventDetail>(`/events/${encodeURIComponent(eventId)}`);
}

export async function createEvent(payload: CreateEventPayload): Promise<EventDetail> {
  if (isMockMode()) return (await getMockHandlers()).createEvent(payload);
  return apiRequest<EventDetail>('/events', { method: 'POST', body: payload });
}

export async function updateEvent(
  eventId: string,
  payload: UpdateEventPayload,
): Promise<EventDetail> {
  if (isMockMode()) return (await getMockHandlers()).updateEvent(eventId, payload);
  return apiRequest<EventDetail>(`/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function cancelEvent(
  eventId: string,
  payload: { reason?: string } = {},
): Promise<EventDetail> {
  if (isMockMode()) return (await getMockHandlers()).cancelEvent(eventId, payload);
  return apiRequest<EventDetail>(`/events/${encodeURIComponent(eventId)}/cancel`, {
    method: 'POST',
    body: payload,
  });
}

export async function deleteEvent(eventId: string): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).deleteEvent(eventId);
  return apiRequest<void>(`/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}
