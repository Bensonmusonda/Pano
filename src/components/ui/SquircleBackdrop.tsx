import React from 'react';

interface SquircleBackdropProps {
  active: boolean;
  className?: string;
}

/**
 * Organic superellipse (squircle, n ≈ 3) background shape with gently bulging
 * sides rather than flat edges + circular corner arcs. Uses --color-primary-subtle
 * so it automatically reflects any chosen Pastel, Vibrant, or Grayscale accent.
 */
export const SquircleBackdrop: React.FC<SquircleBackdropProps> = ({ active, className = '' }) => (
  <svg
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 h-full w-full text-[var(--color-primary-subtle)] transition-all duration-200 ease-out ${
      active ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
    } ${className}`}
  >
    <path
      fill="currentColor"
      d="M 50 0 C 89 0 100 11 100 50 C 100 89 89 100 50 100 C 11 100 0 89 0 50 C 0 11 11 0 50 0 Z"
    />
  </svg>
);
