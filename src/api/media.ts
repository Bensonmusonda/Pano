import { apiRequest, isMockMode } from './client';
import { mockHandlers } from './mocks/handlers';
import type { MediaUploadResult } from './types';

export function uploadMedia(
  file: File,
  purpose: 'flyer' | 'avatar',
): Promise<MediaUploadResult> {
  if (isMockMode()) return mockHandlers.uploadMedia(file, purpose);
  const formData = new FormData();
  formData.append('file', file);
  formData.append('purpose', purpose);
  return apiRequest<MediaUploadResult>('/uploads/media', {
    method: 'POST',
    body: formData,
  });
}
