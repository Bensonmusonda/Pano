import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { AuthResponse } from './types';

export function requestEmailOtp(payload: { email: string }): Promise<{ sent: true; demoHint?: string }> {
  if (isMockMode()) return mockHandlers.requestEmailOtp(payload);
  return apiRequest<{ sent: true }>('/auth/otp/request', {
    method: 'POST',
    body: payload,
  });
}

export function verifyEmailOtp(payload: {
  email: string;
  code: string;
  displayName?: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return mockHandlers.verifyEmailOtp(payload);
  return apiRequest<AuthResponse>('/auth/otp/verify', {
    method: 'POST',
    body: payload,
  });
}

export function registerWithPassword(payload: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return mockHandlers.registerWithPassword(payload);
  return apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export function loginWithPassword(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  if (isMockMode()) return mockHandlers.loginWithPassword(payload);
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export function logout(): Promise<void> {
  if (isMockMode()) return mockHandlers.logout();
  return apiRequest<void>('/auth/logout', { method: 'POST' });
}
