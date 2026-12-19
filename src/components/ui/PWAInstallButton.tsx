import React, { useState } from 'react';
import { Icon } from '@iconify/react';
import { PANO_ICONS } from '../../lib/icons';
import { usePWAInstall } from '../../lib/usePWAInstall';
import { Button } from './Button';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button variant="secondary" onClick={() => void install()}>
        <Icon icon={PANO_ICONS.download} width={18} height={18} aria-hidden="true" />
        <span>{compact ? 'Install' : 'Install app'}</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button variant="secondary" onClick={() => setShowIOSGuide(true)}>
          <Icon icon={PANO_ICONS.download} width={18} height={18} aria-hidden="true" />
          <span>{compact ? 'Install' : 'Add to Home Screen'}</span>
        </Button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-[var(--color-bg-scrim)]"
          >
            <div className="w-full max-w-sm rounded-[var(--radius-xl)] bg-[var(--color-bg-elevated)] p-6 shadow-[var(--shadow-lg)]">
              <div className="flex items-start justify-between gap-4">
                <h2 id="ios-install-title" className="pano-h2 text-[var(--color-text-primary)]">
                  Install Pano on iPhone
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[48px] min-w-[48px] -mt-2 -mr-2 flex items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]"
                >
                  <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] pl-5 list-decimal">
                <li>Tap the Share button in the Safari toolbar.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
                <li>Tap Add to open Pano like a local app.</li>
              </ol>
              <Button
                variant="primary"
                fullWidth
                className="mt-6"
                onClick={() => setShowIOSGuide(false)}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
