import React, { useState } from 'react';
import type { PosterTone } from '../../api/types';

interface TypographicPosterProps {
  title: string;
  areaName: string;
  posterTone: PosterTone;
  flyerUrl: string | null;
  isCancelled?: boolean;
  size?: 'card' | 'hero';
}

const TONE_BG_CLASS: Record<PosterTone, string> = {
  eucalyptus: 'bg-[var(--poster-tone-eucalyptus)]',
  chalk: 'bg-[var(--poster-tone-chalk)]',
  sand: 'bg-[var(--poster-tone-sand)]',
  slate: 'bg-[var(--poster-tone-slate)]',
  clay: 'bg-[var(--poster-tone-clay)]',
};

export const TypographicPoster: React.FC<TypographicPosterProps> = ({
  title,
  areaName,
  posterTone,
  flyerUrl,
  isCancelled = false,
  size = 'card',
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(flyerUrl && !imageFailed);

  return (
    <div
      className={`relative w-full aspect-[16/10] overflow-hidden ${
        size === 'card' ? 'rounded-t-[var(--radius-lg)]' : 'rounded-[var(--radius-lg)]'
      } ${TONE_BG_CLASS[posterTone] ?? 'bg-[var(--poster-tone-chalk)]'} ${
        isCancelled ? 'opacity-70' : ''
      }`}
    >
      {showImage ? (
        <img
          src={flyerUrl!}
          alt={`${title} event flyer`}
          loading="lazy"
          onError={() => setImageFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-caption-size)] font-medium uppercase tracking-wider text-[var(--poster-meta)]">
              {areaName || 'Lusaka'}
            </span>
            {isCancelled && (
              <span className="rounded-[var(--radius-pill)] bg-[var(--color-error-bg)] px-2.5 py-0.5 text-[var(--text-caption-size)] font-medium text-[var(--color-error-text)]">
                Cancelled
              </span>
            )}
          </div>

          <p
            className={`m-0 font-display font-semibold text-[var(--poster-text)] line-clamp-3 ${
              size === 'hero'
                ? 'text-[var(--text-h1-size)] leading-[var(--text-h1-lh)] tracking-[var(--text-h1-ls)]'
                : 'text-[var(--text-h2-size)] leading-[var(--text-h2-lh)] tracking-[var(--text-h2-ls)]'
            }`}
          >
            {title}
          </p>
        </div>
      )}
    </div>
  );
};
