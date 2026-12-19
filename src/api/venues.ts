import { apiRequest, getMockHandlers, isMockMode } from './client';
import type { SearchVenuesParams, Venue } from './types';

export async function searchVenues(params: SearchVenuesParams = {}): Promise<Venue[]> {
  if (isMockMode()) return (await getMockHandlers()).searchVenues(params);
  return apiRequest<Venue[]>('/venues', {
    query: {
      q: params.q,
      lat: params.lat,
      lng: params.lng,
      limit: params.limit,
    },
  });
}
