import type { MediaUploadResult } from '../api/types';

const MAX_DIMENSION = 1400;
const WEBP_QUALITY = 0.8;

export function compressImageFile(file: File): Promise<MediaUploadResult> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const ratio = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * ratio));
        const height = Math.max(1, Math.round(img.height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = 'image/webp';
        const dataUrl = canvas.toDataURL(mimeType, WEBP_QUALITY);
        const approxBytes = Math.round((dataUrl.length * 3) / 4);

        URL.revokeObjectURL(objectUrl);
        resolve({
          url: dataUrl,
          sizeBytes: approxBytes,
          width,
          height,
          mimeType,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image.'));
    };

    img.src = objectUrl;
  });
}
