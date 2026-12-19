import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type {
  CreateEventPayload,
  EventDetail,
  EventSummary,
  ListEventsParams,
  PaginatedEvents,
  UpdateEventPayload,
} from './types';

export function listEvents(params: ListEventsParams = {}): Promise<PaginatedEvents> {
  if (isMockMode()) return mockHandlers.listEvents(params);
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

export function getEventsByIds(eventIds: string[]): Promise<EventSummary[]> {
  if (isMockMode()) return mockHandlers.getEventsByIds(eventIds);
  if (eventIds.length === 0) return Promise.resolve([]);
  return apiRequest<EventSummary[]>('/events/batch', {
    query: { ids: eventIds },
  });
}

export function getEvent(eventId: string): Promise<EventDetail> {
  if (isMockMode()) return mockHandlers.getEvent(eventId);
  return apiRequest<EventDetail>(`/events/${encodeURIComponent(eventId)}`);
}

export function createEvent(payload: CreateEventPayload): Promise<EventDetail> {
  if (isMockMode()) return mockHandlers.createEvent(payload);
  return apiRequest<EventDetail>('/events', { method: 'POST', body: payload });
}

export function updateEvent(
  eventId: string,
  payload: UpdateEventPayload,
): Promise<EventDetail> {
  if (isMockMode()) return mockHandlers.updateEvent(eventId, payload);
  return apiRequest<EventDetail>(`/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function cancelEvent(
  eventId: string,
  payload: { reason?: string } = {},
): Promise<EventDetail> {
  if (isMockMode()) return mockHandlers.cancelEvent(eventId, payload);
  return apiRequest<EventDetail>(`/events/${encodeURIComponent(eventId)}/cancel`, {
    method: 'POST',
    body: payload,
  });
}

export function deleteEvent(eventId: string): Promise<void> {
  if (isMockMode()) return mockHandlers.deleteEvent(eventId);
  return apiRequest<void>(`/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}
