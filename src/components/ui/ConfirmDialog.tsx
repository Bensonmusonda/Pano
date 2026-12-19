import React, { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { PANO_ICONS } from '../../lib/icons';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  isPending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Keep event',
  tone = 'danger',
  isPending = false,
  onConfirm,
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPending, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-[var(--color-bg-scrim)] p-0 sm:items-center sm:p-4"
      onClick={() => !isPending && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[var(--radius-xl)] bg-[var(--color-bg-elevated)] p-6 shadow-[var(--shadow-lg)] sm:rounded-[var(--radius-xl)] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="confirm-dialog-title" className="pano-h2 text-[var(--color-text-primary)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close dialog"
            className="-mt-2 -mr-2 flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]"
          >
            <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
          </button>
        </div>

        <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] leading-[var(--text-body-sm-lh)]">
          {description}
        </p>

        {children}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className={`min-h-[48px] rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold transition-colors disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-[var(--color-error-bg)] text-[var(--color-error-text)] hover:opacity-90'
                : 'pano-btn-primary'
            }`}
          >
            {isPending ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
