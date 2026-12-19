import { apiRequest, getMockHandlers, isMockMode } from './client';
import type { ReportTargetType, SafetyReport, UserSummary } from './types';

export async function submitReport(payload: {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<SafetyReport> {
  if (isMockMode()) return (await getMockHandlers()).submitReport(payload);
  return apiRequest<SafetyReport>('/reports', { method: 'POST', body: payload });
}

export async function blockUser(userId: string): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).blockUser(userId);
  return apiRequest<void>(`/blocks/${encodeURIComponent(userId)}`, { method: 'PUT' });
}

export async function unblockUser(userId: string): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).unblockUser(userId);
  return apiRequest<void>(`/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export async function listBlockedUsers(): Promise<UserSummary[]> {
  if (isMockMode()) return (await getMockHandlers()).listBlockedUsers();
  return apiRequest<UserSummary[]>('/me/blocks');
}
