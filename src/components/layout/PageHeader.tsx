import React from 'react';
import { Icon } from '@iconify/react';
import { PANO_ICONS } from '../../lib/icons';

interface PageHeaderProps {
  title?: string;
  onBack: () => void;
  backAriaLabel?: string;
  rightSlot?: React.ReactNode;
  maxWidthClass?: string;
  bottomContent?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  onBack,
  backAriaLabel = 'Go back',
  rightSlot,
  maxWidthClass = 'max-w-2xl',
  bottomContent,
}) => {
  return (
    <header className="sticky top-0 z-[var(--z-nav)] border-b border-[var(--color-border-divider)] bg-[var(--color-bg-surface)]">
      <div
        className={`mx-auto grid ${maxWidthClass} grid-cols-[48px_minmax(0,1fr)_48px] items-center gap-2 px-2 py-1.5`}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label={backAriaLabel}
          title={backAriaLabel}
          className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          <Icon icon={PANO_ICONS.back} width={22} height={22} aria-hidden="true" />
        </button>

        <div className="min-w-0 text-center">
          {title ? (
            <span className="block truncate text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
              {title}
            </span>
          ) : null}
        </div>

        <div className="flex h-[48px] w-[48px] items-center justify-end">
          {rightSlot ?? null}
        </div>
      </div>
      {bottomContent}
    </header>
  );
};
