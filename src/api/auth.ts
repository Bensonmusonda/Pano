import { apiRequest, getMockHandlers, isMockMode } from './client';
import type { AuthResponse } from './types';

export async function requestEmailOtp(payload: {
  email: string;
}): Promise<{ sent: true; demoHint?: string }> {
  if (isMockMode()) return (await getMockHandlers()).requestEmailOtp(payload);
  return apiRequest<{ sent: true; demoHint?: string }>('/auth/otp/request', {
    method: 'POST',
    body: payload,
  });
}

export async function verifyEmailOtp(payload: {
  email: string;
  code: string;
  displayName?: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return (await getMockHandlers()).verifyEmailOtp(payload);
  return apiRequest<AuthResponse>('/auth/otp/verify', {
    method: 'POST',
    body: payload,
  });
}

export async function registerWithPassword(payload: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return (await getMockHandlers()).registerWithPassword(payload);
  return apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export async function loginWithPassword(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return (await getMockHandlers()).loginWithPassword(payload);
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export async function logout(): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).logout();
  return apiRequest<void>('/auth/logout', { method: 'POST' });
}
