import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { ThemePreference, UserProfile, UserSummary } from './types';

export function getCurrentUser(): Promise<UserProfile | null> {
  if (isMockMode()) return mockHandlers.getCurrentUser();
  return apiRequest<UserProfile | null>('/me');
}

export function updateCurrentUser(payload: {
  displayName?: string;
  bio?: string;
  avatarUrl?: string | null;
  themePreference?: ThemePreference;
  savedEventIds?: string[];
}): Promise<UserProfile> {
  if (isMockMode()) return mockHandlers.updateCurrentUser(payload);
  return apiRequest<UserProfile>('/me', { method: 'PATCH', body: payload });
}

export function deleteAccount(payload: { confirmText: 'DELETE' }): Promise<void> {
  if (isMockMode()) return mockHandlers.deleteAccount(payload);
  return apiRequest<void>('/me', { method: 'DELETE', body: payload });
}

export function getUserProfile(userId: string): Promise<UserSummary> {
  if (isMockMode()) return mockHandlers.getUserProfile(userId);
  return apiRequest<UserSummary>(`/users/${encodeURIComponent(userId)}`);
}
