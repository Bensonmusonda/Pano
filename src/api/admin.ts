import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type {
  CreateEventPayload,
  EventDetail,
  NicheConfig,
  ReportResolutionAction,
  ReportStatus,
  SafetyReport,
  Tag,
} from './types';

export function adminCreateNiche(payload: Omit<NicheConfig, 'id'>): Promise<NicheConfig> {
  if (isMockMode()) return mockHandlers.adminCreateNiche(payload);
  return apiRequest<NicheConfig>('/admin/niches', { method: 'POST', body: payload });
}

export function adminUpdateNiche(
  nicheId: string,
  payload: Partial<Omit<NicheConfig, 'id'>>,
): Promise<NicheConfig> {
  if (isMockMode()) return mockHandlers.adminUpdateNiche(nicheId, payload);
  return apiRequest<NicheConfig>(`/admin/niches/${encodeURIComponent(nicheId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function adminCreateTag(payload: {
  nicheSlug: string;
  name: string;
  slug: string;
}): Promise<Tag> {
  if (isMockMode()) return mockHandlers.adminCreateTag(payload);
  return apiRequest<Tag>('/admin/tags', { method: 'POST', body: payload });
}

export function adminUpdateTag(
  tagId: string,
  payload: Partial<Pick<Tag, 'name' | 'slug' | 'isActive'>>,
): Promise<Tag> {
  if (isMockMode()) return mockHandlers.adminUpdateTag(tagId, payload);
  return apiRequest<Tag>(`/admin/tags/${encodeURIComponent(tagId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function adminListReports(status?: ReportStatus): Promise<SafetyReport[]> {
  if (isMockMode()) return mockHandlers.adminListReports(status);
  return apiRequest<SafetyReport[]>('/admin/reports', { query: { status } });
}

export function adminResolveReport(
  reportId: string,
  payload: { action: ReportResolutionAction; note?: string },
): Promise<SafetyReport> {
  if (isMockMode()) return mockHandlers.adminResolveReport(reportId, payload);
  return apiRequest<SafetyReport>(
    `/admin/reports/${encodeURIComponent(reportId)}/resolve`,
    { method: 'POST', body: payload },
  );
}

export function adminSeedEvent(payload: CreateEventPayload): Promise<EventDetail> {
  if (isMockMode()) return mockHandlers.adminSeedEvent(payload);
  return apiRequest<EventDetail>('/admin/events', { method: 'POST', body: payload });
}
