import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { AppConfig, Area, Tag } from './types';

export function getAppConfig(niche?: string): Promise<AppConfig> {
  if (isMockMode()) return mockHandlers.getAppConfig(niche);
  return apiRequest<AppConfig>('/config', { query: { niche } });
}

export function listTags(nicheSlug?: string, includeInactive = false): Promise<Tag[]> {
  if (isMockMode()) return mockHandlers.listTags(nicheSlug, includeInactive);
  return apiRequest<Tag[]>('/tags', {
    query: { niche: nicheSlug, includeInactive },
  });
}

export function searchAreas(query?: string): Promise<Area[]> {
  if (isMockMode()) return mockHandlers.searchAreas(query);
  return apiRequest<Area[]>('/areas', { query: { q: query } });
}
