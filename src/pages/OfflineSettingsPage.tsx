import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { Toast } from '../components/ui/Toast';
import { env } from '../config/env';
import {
  clearOfflineCache,
  getOfflineCacheStats,
  isOfflineSimulated,
  setOfflineSimulated,
} from '../lib/offlineCache';

export const OfflineSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [cacheCount, setCacheCount] = useState(() => getOfflineCacheStats().count);
  const [offlineSim, setOfflineSim] = useState(() => isOfflineSimulated());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const syncCache = () => setCacheCount(getOfflineCacheStats().count);
    const syncOffline = () => setOfflineSim(isOfflineSimulated());
    window.addEventListener('pano-cache-change', syncCache);
    window.addEventListener('pano-offline-change', syncOffline);
    return () => {
      window.removeEventListener('pano-cache-change', syncCache);
      window.removeEventListener('pano-offline-change', syncOffline);
    };
  }, []);

  const handleToggleOfflineSim = () => {
    const next = !offlineSim;
    setOfflineSimulated(next);
    setOfflineSim(next);
    setToastMessage(
      next
        ? 'Simulated offline mode enabled. Explore & Event Detail now use cached data.'
        : 'Back online.',
    );
  };

  const handleClearCache = () => {
    clearOfflineCache();
    setCacheCount(0);
    setToastMessage('Offline event cache cleared.');
  };

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Offline & storage"
          onBack={() => navigate('/settings')}
          backAriaLabel="Back to Settings"
        />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-16 space-y-6">
          <div className="space-y-1">
            <h1 className="pano-h2 text-[var(--color-text-primary)]">Saved Lusaka events</h1>
            <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
              Recently viewed gatherings and landmark hints are cached on this device so you can still check venues when mobile signal drops.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-4 py-4">
            <div className="space-y-0.5">
              <p className="m-0 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] tabular-nums">
                {cacheCount} {cacheCount === 1 ? 'event' : 'events'} saved
              </p>
              <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                Stored locally in this browser
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearCache}
              disabled={cacheCount === 0}
              className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] shadow-[var(--shadow-sm)] hover:bg-[var(--color-bg-muted)] disabled:opacity-50 transition-colors"
            >
              Clear cache
            </button>
          </div>

          {env.enableDevControls && (
            <div className="border-t border-[var(--color-border-divider)] pt-6 space-y-3">
              <h2 className="pano-h3 text-[var(--color-text-primary)]">Connection preview</h2>
              <div className="flex items-center justify-between gap-4 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-4 py-3.5">
                <div className="space-y-0.5 min-w-0">
                  <p className="m-0 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                    Simulate offline mode
                  </p>
                  <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                    Preview the cached-data experience and offline banner across Explore and Event Detail.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={offlineSim}
                  aria-label="Simulate offline mode"
                  onClick={handleToggleOfflineSim}
                  className="flex min-h-[48px] min-w-[54px] shrink-0 items-center justify-center rounded-[var(--radius-md)]"
                >
                  <span
                    className={`relative inline-flex h-[32px] w-[54px] items-center rounded-[var(--radius-pill)] p-1 transition-colors ${
                      offlineSim ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-bg-muted)]'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-sm)] transition-transform ${
                        offlineSim ? 'translate-x-[22px]' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          )}
        </main>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};
