import React, { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { PANO_ICONS } from '../../lib/icons';
import { formatSavedAgo, getOfflineCacheStats } from '../../lib/offlineCache';
import { useOnlineStatus } from '../../lib/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [savedLabel, setSavedLabel] = useState(() =>
    formatSavedAgo(getOfflineCacheStats().savedAt),
  );

  useEffect(() => {
    const sync = () => {
      setSavedLabel(formatSavedAgo(getOfflineCacheStats().savedAt));
    };
    sync();
    window.addEventListener('pano-cache-change', sync);
    window.addEventListener('pano-offline-change', sync);
    return () => {
      window.removeEventListener('pano-cache-change', sync);
      window.removeEventListener('pano-offline-change', sync);
    };
  }, [isOnline]);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 left-0 right-0 z-[var(--z-banner)] flex items-center justify-center gap-2 px-4 py-2 text-[var(--text-label-size)] font-medium bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] shadow-[var(--shadow-sm)]"
    >
      <Icon icon={PANO_ICONS.cloudOff} width={18} height={18} aria-hidden="true" />
      <span>You&apos;re offline — showing events saved {savedLabel}.</span>
    </div>
  );
};
