import React, { useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { uploadMedia } from '../../api';
import { PANO_ICONS } from '../../lib/icons';

interface FlyerUploaderProps {
  flyerUrl: string | null;
  compressedKb: number | null;
  onUploaded: (url: string, sizeKb: number) => void;
  onRemove: () => void;
}

export const FlyerUploader: React.FC<FlyerUploaderProps> = ({
  flyerUrl,
  compressedKb,
  onUploaded,
  onRemove,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please choose a JPG, PNG, or WebP image.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    try {
      const result = await uploadMedia(file, 'flyer');
      const sizeKb = Math.max(1, Math.round(result.sizeBytes / 1024));
      onUploaded(result.url, sizeKb);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
        aria-label="Upload event flyer image"
      />

      {flyerUrl ? (
        <div className="space-y-2.5">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
            <img
              src={flyerUrl}
              alt="Event flyer preview"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--text-caption-size)] font-medium text-[var(--color-success-text)] tabular-nums">
              {compressedKb !== null ? `Ready · ${compressedKb} KB` : 'Flyer ready'}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={isProcessing}
                className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
              >
                Replace photo
              </button>
              <button
                type="button"
                onClick={onRemove}
                disabled={isProcessing}
                className="min-h-[48px] rounded-[var(--radius-md)] px-3 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isProcessing}
          className="flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 text-center transition-colors hover:bg-[var(--color-bg-muted)] disabled:opacity-60"
        >
          <Icon
            icon={PANO_ICONS.upload}
            width={24}
            height={24}
            className="text-[var(--color-text-secondary)]"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="m-0 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
              {isProcessing ? 'Optimizing image…' : 'Upload a flyer photo (optional)'}
            </p>
            <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
              Auto-resized in your browser for fast loading on mobile data.
            </p>
          </div>
        </button>
      )}

      {error && (
        <p role="alert" className="m-0 text-[var(--text-caption-size)] font-medium text-[var(--color-error-text)]">
          {error}
        </p>
      )}
    </div>
  );
};
