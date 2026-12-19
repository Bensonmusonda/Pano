import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { CreateWishPayload, EventWish, ListWishesParams } from './types';

export function listWishes(params: ListWishesParams = {}): Promise<EventWish[]> {
  if (isMockMode()) return mockHandlers.listWishes(params);
  return apiRequest<EventWish[]>('/wishes', {
    query: {
      niche: params.niche,
      areaSlug: params.areaSlug,
    },
  });
}

export function createWish(payload: CreateWishPayload): Promise<EventWish> {
  if (isMockMode()) return mockHandlers.createWish(payload);
  return apiRequest<EventWish>('/wishes', { method: 'POST', body: payload });
}

export function toggleWishSupport(wishId: string, guestActorId?: string): Promise<EventWish> {
  if (isMockMode()) return mockHandlers.toggleWishSupport(wishId, guestActorId);
  return apiRequest<EventWish>(`/wishes/${encodeURIComponent(wishId)}/support`, {
    method: 'POST',
  });
}

export function deleteWish(wishId: string, guestActorId?: string): Promise<void> {
  if (isMockMode()) return mockHandlers.deleteWish(wishId, guestActorId);
  return apiRequest<void>(`/wishes/${encodeURIComponent(wishId)}`, {
    method: 'DELETE',
  });
}
