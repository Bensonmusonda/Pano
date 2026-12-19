import { apiRequest, getMockHandlers, isMockMode } from './client';
import type { AppConfig, Area, Tag } from './types';

export async function getAppConfig(niche?: string): Promise<AppConfig> {
  if (isMockMode()) return (await getMockHandlers()).getAppConfig(niche);
  return apiRequest<AppConfig>('/config', { query: { niche } });
}

export async function listTags(nicheSlug?: string, includeInactive = false): Promise<Tag[]> {
  if (isMockMode()) return (await getMockHandlers()).listTags(nicheSlug, includeInactive);
  return apiRequest<Tag[]>('/tags', {
    query: { niche: nicheSlug, includeInactive },
  });
}

export async function searchAreas(query?: string): Promise<Area[]> {
  if (isMockMode()) return (await getMockHandlers()).searchAreas(query);
  return apiRequest<Area[]>('/areas', { query: { q: query } });
}
