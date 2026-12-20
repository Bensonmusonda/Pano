import {
  apiRequest,
  clearSessionToken,
  getMockHandlers,
  isMockMode,
  setSessionToken,
} from './client';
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
  const res = await apiRequest<AuthResponse>('/auth/otp/verify', {
    method: 'POST',
    body: payload,
  });
  setSessionToken(res.sessionToken ?? null);
  return res;
}

export async function registerWithPassword(payload: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return (await getMockHandlers()).registerWithPassword(payload);
  const res = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: payload,
  });
  setSessionToken(res.sessionToken ?? null);
  return res;
}

export async function loginWithPassword(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return (await getMockHandlers()).loginWithPassword(payload);
  const res = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: payload,
  });
  setSessionToken(res.sessionToken ?? null);
  return res;
}

export async function resetPasswordWithOtp(payload: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return (await getMockHandlers()).resetPasswordWithOtp(payload);
  const res = await apiRequest<AuthResponse>('/auth/password/reset', {
    method: 'POST',
    body: payload,
  });
  setSessionToken(res.sessionToken ?? null);
  return res;
}

export async function logout(): Promise<void> {
  if (isMockMode()) return (await getMockHandlers()).logout();
  try {
    await apiRequest<void>('/auth/logout', { method: 'POST' });
  } finally {
    clearSessionToken();
  }
}
