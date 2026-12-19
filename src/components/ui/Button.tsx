import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'pano-btn-primary px-5 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium',
  secondary:
    'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] px-5 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium',
  ghost:
    'bg-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] px-4 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium',
  icon:
    'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] w-[48px] h-[48px] rounded-[var(--radius-pill)] shadow-[var(--shadow-md)]',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 min-h-[48px] min-w-[48px] transition-colors disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${VARIANT_CLASSES[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
