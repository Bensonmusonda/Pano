import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { SearchVenuesParams, Venue } from './types';

export function searchVenues(params: SearchVenuesParams = {}): Promise<Venue[]> {
  if (isMockMode()) return mockHandlers.searchVenues(params);
  return apiRequest<Venue[]>('/venues', {
    query: {
      q: params.q,
      lat: params.lat,
      lng: params.lng,
      limit: params.limit,
    },
  });
}
