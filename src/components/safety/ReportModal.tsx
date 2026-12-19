import React, { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { submitReport } from '../../api';
import type { ReportTargetType } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';

interface ReportModalProps {
  isOpen: boolean;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmitted: () => void;
}

const EVENT_REASONS = [
  'Inaccurate location or landmark',
  'Spam or misleading listing',
  'Inappropriate or unsafe content',
  'Duplicate or fake event',
  'Other',
];

const USER_REASONS = [
  'Spam or fake events',
  'Harassment or unsafe behavior',
  'Impersonation',
  'Other',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  targetType,
  targetId,
  targetLabel,
  onClose,
  onSubmitted,
}) => {
  const queryClient = useQueryClient();
  const reasons = targetType === 'event' ? EVENT_REASONS : USER_REASONS;
  const [selectedReason, setSelectedReason] = useState(reasons[0]);
  const [details, setDetails] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedReason(reasons[0]);
      setDetails('');
      setErrorMsg(null);
    }
  }, [isOpen, targetType]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const reportMutation = useMutation({
    mutationFn: () =>
      submitReport({
        targetType,
        targetId,
        reason: selectedReason,
        details: details.trim() || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      onSubmitted();
      onClose();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit report right now.');
    },
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    reportMutation.mutate();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-[var(--color-bg-scrim)] p-0 sm:items-center sm:p-4"
      onClick={() => !reportMutation.isPending && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto pano-scroll rounded-t-[var(--radius-xl)] bg-[var(--color-bg-elevated)] p-6 shadow-[var(--shadow-lg)] sm:rounded-[var(--radius-xl)] space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h2 id="report-modal-title" className="pano-h2 text-[var(--color-text-primary)]">
              {targetType === 'event' ? 'Report event' : 'Report user'}
            </h2>
            <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] truncate">
              {targetLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={reportMutation.isPending}
            aria-label="Close report modal"
            className="-mt-2 -mr-2 flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]"
          >
            <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="border-0 p-0 m-0 space-y-1.5">
            <legend className="mb-2 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
              Why are you reporting this?
            </legend>
            {reasons.map((reason) => {
              const checked = selectedReason === reason;
              return (
                <label
                  key={reason}
                  className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-[var(--radius-md)] px-3.5 py-2.5 transition-colors ${
                    checked
                      ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={reason}
                    checked={checked}
                    onChange={() => setSelectedReason(reason)}
                    className="h-4 w-4 accent-[var(--color-primary)] shrink-0"
                  />
                  <span className="text-[var(--text-body-sm-size)] font-medium">{reason}</span>
                </label>
              );
            })}
          </fieldset>

          <div className="space-y-1.5">
            <label
              htmlFor="report-details"
              className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
            >
              Additional details (optional)
            </label>
            <textarea
              id="report-details"
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share any context that helps our team review this quickly."
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] resize-y"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={reportMutation.isPending}
              className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reportMutation.isPending}
              className="pano-btn-primary min-h-[48px] rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
            >
              {reportMutation.isPending ? 'Submitting…' : 'Submit report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
