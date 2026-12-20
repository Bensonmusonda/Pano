import { apiRequest, getMockHandlers, isMockMode } from './client';
import type { CreateWishPayload, EventWish, ListWishesParams } from './types';

function readOrCreateGuestActorId(explicitId?: string): string {
  if (explicitId) return explicitId;
  if (typeof window === 'undefined') return 'guest-local';
  const key = 'pano_guest_actor_id_v1';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? `guest-${crypto.randomUUID()}`
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(key, generated);
    return generated;
  } catch {
    return 'guest-local';
  }
}

export async function listWishes(params: ListWishesParams = {}): Promise<EventWish[]> {
  if (isMockMode()) return (await getMockHandlers()).listWishes(params);
  const guestId = readOrCreateGuestActorId();
  return apiRequest<EventWish[]>('/wishes', {
    headers: { 'X-Pano-Guest-Id': guestId },
    query: {
      niche: params.niche,
      areaSlug: params.areaSlug,
    },
  });
}

export async function createWish(payload: CreateWishPayload): Promise<EventWish> {
  if (isMockMode()) return (await getMockHandlers()).createWish(payload);
  const guestId = readOrCreateGuestActorId();
  return apiRequest<EventWish>('/wishes', {
    method: 'POST',
    headers: { 'X-Pano-Guest-Id': guestId },
    body: payload,
  });
}

export async function toggleWishSupport(wishId: string, guestActorId?: string): Promise<EventWish> {
  if (isMockMode()) return (await getMockHandlers()).toggleWishSupport(wishId, guestActorId);
  const guestId = readOrCreateGuestActorId(guestActorId);
  return apiRequest<EventWish>(`/wishes/${encodeURIComponent(wishId)}/support`, {
    method: 'POST',
    headers: { 'X-Pano-Guest-Id': guestId },
  });
}

export async function deleteWish(wishId: string, guestActorId?: string): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).deleteWish(wishId, guestActorId);
  const guestId = readOrCreateGuestActorId(guestActorId);
  return apiRequest<void>(`/wishes/${encodeURIComponent(wishId)}`, {
    method: 'DELETE',
    headers: { 'X-Pano-Guest-Id': guestId },
  });
}
