import React, { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { PANO_ICONS } from '../../lib/icons';

export interface ToastProps {
  message: string | null;
  onDismiss: () => void;
  durationMs?: number;
}

export const Toast: React.FC<ToastProps> = ({ message, onDismiss, durationMs = 4000 }) => {
  useEffect(() => {
    if (!message || durationMs <= 0) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-4 right-4 top-20 min-[900px]:top-4 min-[900px]:left-auto min-[900px]:right-4 z-[var(--z-toast)] mx-auto flex max-w-sm items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-elevated)] pl-4 pr-1 py-1 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] shadow-[var(--shadow-lg)]"
    >
      <span className="py-2">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] transition-colors"
      >
        <Icon icon={PANO_ICONS.close} width={18} height={18} aria-hidden="true" />
      </button>
    </div>
  );
};
