import React, { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import type { Area, CreateWishPayload, Tag } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';

interface WishComposerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  areas: Area[];
  tags: Tag[];
  nicheSlug: string;
  isSignedIn: boolean;
  isSubmitting: boolean;
  onSubmit: (payload: CreateWishPayload) => void;
}

const TIMING_OPTIONS = [
  'Weekend mornings',
  'Weekend afternoons',
  'Weekday evenings',
  'Flexible',
] as const;

export const WishComposerSheet: React.FC<WishComposerSheetProps> = ({
  isOpen,
  onClose,
  areas,
  tags,
  nicheSlug,
  isSignedIn,
  isSubmitting,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [areaSlug, setAreaSlug] = useState('');
  const [preferredTiming, setPreferredTiming] = useState<string>('Weekend mornings');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [guestName, setGuestName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (!areaSlug && areas.length > 0) {
      setAreaSlug(areas[0].slug);
    }
  }, [isOpen, areas, areaSlug]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleTag = (slug: string) => {
    setError(null);
    setSelectedTags((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 3) {
        setError('Pick up to 3 topics.');
        return prev;
      }
      return [...prev, slug];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 100) {
      setError('Give your wish a short title (at least 3 characters).');
      return;
    }
    const chosenArea = areas.find((a) => a.slug === areaSlug) ?? areas[0];
    if (!chosenArea) {
      setError('Choose a Lusaka neighborhood for this wish.');
      return;
    }

    onSubmit({
      nicheSlug,
      title: trimmedTitle,
      details: details.trim(),
      areaSlug: chosenArea.slug,
      areaName: chosenArea.name,
      preferredTiming,
      tagSlugs: selectedTags,
      guestName: !isSignedIn ? guestName.trim() || undefined : undefined,
    });

    // Reset form fields for next open
    setTitle('');
    setDetails('');
    setSelectedTags([]);
    setPreferredTiming('Weekend mornings');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wish-composer-title"
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-[var(--color-bg-scrim)] min-[900px]:items-center min-[900px]:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--radius-xl)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-lg)] min-[900px]:rounded-[var(--radius-xl)]">
        {/* Header */}
        <div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center border-b border-[var(--color-border-divider)] px-2 py-2">
          <div aria-hidden="true" />
          <h2
            id="wish-composer-title"
            className="m-0 truncate text-center text-[var(--text-body-size)] font-semibold text-[var(--color-text-primary)]"
          >
            Make a wish
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wish form"
            className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
          >
            <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="wish-composer-form"
          onSubmit={handleSubmit}
          noValidate
          className="pano-scroll flex-1 overflow-y-auto px-5 py-5 space-y-5"
        >
          <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
            Suggest an event you would love to attend in Lusaka. Neighbors can back it and local
            organizers can turn it into a real gathering.
          </p>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="wish-title"
                className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
              >
                What kind of event?
              </label>
              <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                {title.trim().length}/100
              </span>
            </div>
            <input
              id="wish-title"
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Saturday Ceramic & Pottery Meetup"
              className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wish-area"
              className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
            >
              Lusaka area
            </label>
            <select
              id="wish-area"
              value={areaSlug}
              onChange={(e) => setAreaSlug(e.target.value)}
              className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)]"
            >
              {areas.map((area) => (
                <option key={area.id} value={area.slug}>
                  {area.name} — {area.subtitle}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
              Preferred timing
            </span>
            <div className="grid grid-cols-2 gap-2">
              {TIMING_OPTIONS.map((option) => {
                const active = preferredTiming === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPreferredTiming(option)}
                    className={`min-h-[48px] rounded-[var(--radius-md)] px-3 text-[var(--text-body-sm-size)] font-medium transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          {tags.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                  Topics (optional)
                </span>
                <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                  {selectedTags.length}/3
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => {
                  const active = selectedTags.includes(tag.slug);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTag(tag.slug)}
                      className={`min-h-[44px] rounded-[var(--radius-md)] px-3.5 text-[var(--text-body-sm-size)] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                          : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="wish-details"
              className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
            >
              Details or venue idea (optional)
            </label>
            <textarea
              id="wish-details"
              rows={3}
              maxLength={400}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share the vibe, format, or a spot in that neighborhood that would fit."
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] resize-y"
            />
          </div>

          {!isSignedIn && (
            <div className="space-y-1.5">
              <label
                htmlFor="wish-guest-name"
                className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
              >
                Your name (optional)
              </label>
              <input
                id="wish-guest-name"
                type="text"
                maxLength={50}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Shown as Lusaka neighbor if left blank"
                className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="m-0 rounded-[var(--radius-md)] bg-[var(--color-error-bg)] px-3.5 py-2.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]"
            >
              {error}
            </p>
          )}
        </form>

        {/* Footer CTA */}
        <div className="border-t border-[var(--color-border-divider)] bg-[var(--color-bg-surface)] px-5 py-3.5">
          <button
            type="submit"
            form="wish-composer-form"
            disabled={isSubmitting}
            className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
          >
            {isSubmitting ? 'Posting wish…' : 'Post wish'}
          </button>
        </div>
      </div>
    </div>
  );
};
