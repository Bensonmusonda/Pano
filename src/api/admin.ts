import { apiRequest, getMockHandlers, isMockMode } from './client';
import type {
  CreateEventPayload,
  EventDetail,
  NicheConfig,
  ReportResolutionAction,
  ReportStatus,
  SafetyReport,
  Tag,
} from './types';

export async function adminCreateNiche(payload: Omit<NicheConfig, 'id'>): Promise<NicheConfig> {
  if (isMockMode()) return (await getMockHandlers()).adminCreateNiche(payload);
  return apiRequest<NicheConfig>('/admin/niches', { method: 'POST', body: payload });
}

export async function adminUpdateNiche(
  nicheId: string,
  payload: Partial<Omit<NicheConfig, 'id'>>,
): Promise<NicheConfig> {
  if (isMockMode()) return (await getMockHandlers()).adminUpdateNiche(nicheId, payload);
  return apiRequest<NicheConfig>(`/admin/niches/${encodeURIComponent(nicheId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function adminCreateTag(payload: {
  nicheSlug: string;
  name: string;
  slug: string;
}): Promise<Tag> {
  if (isMockMode()) return (await getMockHandlers()).adminCreateTag(payload);
  return apiRequest<Tag>('/admin/tags', { method: 'POST', body: payload });
}

export async function adminUpdateTag(
  tagId: string,
  payload: Partial<Pick<Tag, 'name' | 'slug' | 'isActive'>>,
): Promise<Tag> {
  if (isMockMode()) return (await getMockHandlers()).adminUpdateTag(tagId, payload);
  return apiRequest<Tag>(`/admin/tags/${encodeURIComponent(tagId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function adminListReports(status?: ReportStatus): Promise<SafetyReport[]> {
  if (isMockMode()) return (await getMockHandlers()).adminListReports(status);
  return apiRequest<SafetyReport[]>('/admin/reports', { query: { status } });
}

export async function adminResolveReport(
  reportId: string,
  payload: { action: ReportResolutionAction; note?: string },
): Promise<SafetyReport> {
  if (isMockMode()) return (await getMockHandlers()).adminResolveReport(reportId, payload);
  return apiRequest<SafetyReport>(
    `/admin/reports/${encodeURIComponent(reportId)}/resolve`,
    { method: 'POST', body: payload },
  );
}

export async function adminSeedEvent(payload: CreateEventPayload): Promise<EventDetail> {
  if (isMockMode()) return (await getMockHandlers()).adminSeedEvent(payload);
  return apiRequest<EventDetail>('/admin/events', { method: 'POST', body: payload });
}
