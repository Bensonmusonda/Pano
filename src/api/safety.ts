import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { ReportTargetType, SafetyReport, UserSummary } from './types';

export function submitReport(payload: {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<SafetyReport> {
  if (isMockMode()) return mockHandlers.submitReport(payload);
  return apiRequest<SafetyReport>('/reports', { method: 'POST', body: payload });
}

export function blockUser(userId: string): Promise<void> {
  if (isMockMode()) return mockHandlers.blockUser(userId);
  return apiRequest<void>(`/blocks/${encodeURIComponent(userId)}`, { method: 'PUT' });
}

export function unblockUser(userId: string): Promise<void> {
  if (isMockMode()) return mockHandlers.unblockUser(userId);
  return apiRequest<void>(`/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export function listBlockedUsers(): Promise<UserSummary[]> {
  if (isMockMode()) return mockHandlers.listBlockedUsers();
  return apiRequest<UserSummary[]>('/me/blocks');
}
