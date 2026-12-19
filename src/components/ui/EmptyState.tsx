import React from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'default' | 'error';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  tone = 'default',
  className = '',
}) => {
  const containerTone =
    tone === 'error'
      ? 'bg-[var(--color-error-bg)] text-[var(--color-error-text)]'
      : 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)]';

  const bodyTone =
    tone === 'error' ? 'text-[var(--color-error-text)]' : 'text-[var(--color-text-secondary)]';

  return (
    <div
      className={`rounded-[var(--radius-xl)] p-6 shadow-[var(--shadow-md)] space-y-3 ${containerTone} ${className}`}
    >
      <h2 className="pano-h3">{title}</h2>
      <p className={`m-0 text-[var(--text-body-sm-size)] leading-[var(--text-body-sm-lh)] ${bodyTone}`}>
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="pt-1">
          <Button variant="primary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
};
