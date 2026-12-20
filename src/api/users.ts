import { apiRequest, clearSessionToken, getMockHandlers, isMockMode } from './client';
import type { ThemePreference, UserProfile, UserSummary } from './types';

export async function getCurrentUser(): Promise<UserProfile | null> {
  if (isMockMode()) return (await getMockHandlers()).getCurrentUser();
  return apiRequest<UserProfile | null>('/me');
}

export async function updateCurrentUser(payload: {
  displayName?: string;
  bio?: string;
  avatarUrl?: string | null;
  themePreference?: ThemePreference;
  savedEventIds?: string[];
}): Promise<UserProfile> {
  if (isMockMode()) return (await getMockHandlers()).updateCurrentUser(payload);
  return apiRequest<UserProfile>('/me', { method: 'PATCH', body: payload });
}

export async function updatePassword(payload: {
  currentPassword?: string;
  newPassword: string;
}): Promise<UserProfile> {
  if (isMockMode()) return (await getMockHandlers()).updatePassword(payload);
  return apiRequest<UserProfile>('/me/password', { method: 'POST', body: payload });
}

export async function deleteAccount(payload: { confirmText: 'DELETE' }): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).deleteAccount(payload);
  await apiRequest<void>('/me', { method: 'DELETE', body: payload });
  clearSessionToken();
}

export async function getUserProfile(userId: string): Promise<UserSummary> {
  if (isMockMode()) return (await getMockHandlers()).getUserProfile(userId);
  return apiRequest<UserSummary>(`/users/${encodeURIComponent(userId)}`);
}
