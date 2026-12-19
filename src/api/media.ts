import { apiRequest, getMockHandlers, isMockMode } from './client';
import type { MediaUploadResult } from './types';

export async function uploadMedia(
  file: File,
  purpose: 'flyer' | 'avatar',
): Promise<MediaUploadResult> {
  if (isMockMode()) return (await getMockHandlers()).uploadMedia(file, purpose);
  const formData = new FormData();
  formData.append('file', file);
  formData.append('purpose', purpose);
  return apiRequest<MediaUploadResult>('/uploads/media', {
    method: 'POST',
    body: formData,
  });
}
