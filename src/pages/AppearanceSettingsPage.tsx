import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import type { ThemePreference } from '../api/types';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { Toast } from '../components/ui/Toast';
import { PANO_ICONS } from '../lib/icons';
import {
  CORNER_STYLE_OPTIONS,
  FONT_SCALE_OPTIONS,
  LIST_DENSITY_OPTIONS,
  PALETTE_FAMILIES,
  PALETTE_SPECTRUM,
  getAccentSwatch,
  useAppearance,
} from '../state/AppearanceContext';
import { useAuth } from '../state/AuthContext';

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const FONT_SAMPLE_PX: Record<string, string> = {
  compact: 'text-[14px]',
  default: 'text-[16px]',
  large: 'text-[19px]',
  xlarge: 'text-[22px]',
};

export const AppearanceSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { themePreference, setThemePreference } = useAuth();
  const {
    paletteFamily,
    accentColor,
    fontScale,
    cornerStyle,
    listDensity,
    reduceMotion,
    setPaletteFamily,
    setAccentColor,
    setFontScale,
    setCornerStyle,
    setListDensity,
    setReduceMotion,
    resetAppearance,
    isDefault,
  } = useAppearance();

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeSwatch = getAccentSwatch(accentColor);
  const activeFamilyLabel =
    PALETTE_FAMILIES.find((f) => f.id === paletteFamily)?.label ?? 'Pastel';
  const spectrumSwatches = PALETTE_SPECTRUM[paletteFamily];

  const handleReset = () => {
    resetAppearance();
    setThemePreference('system');
    setToastMessage('Appearance restored to defaults.');
  };

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Appearance"
          onBack={() => navigate('/settings')}
          backAriaLabel="Back to Settings"
        />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-16 space-y-8">
          {/* Live Preview */}
          <section aria-label="Live appearance preview" className="space-y-2.5">
            <p className="m-0 text-[var(--text-caption-size)] font-semibold text-[var(--color-text-muted)]">
              Live preview
            </p>
            <div className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-4 py-[var(--event-row-py)] shadow-[var(--shadow-sm)]">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="m-0 text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] tabular-nums">
                    Sat, 10:00 CAT · 2.4 km
                  </p>
                  <p className="m-0 font-display text-[var(--text-body-size)] font-semibold leading-snug text-[var(--color-text-primary)] truncate">
                    Lusaka Saturday Makers Market
                  </p>
                  <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] truncate">
                    Foxdale Court · Behind Zamtel kiosk
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  className="flex h-[var(--event-thumb-size)] w-[var(--event-thumb-size)] shrink-0 flex-col items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]"
                >
                  <span className="text-[11px] font-semibold tracking-wider leading-none">SAT</span>
                  <span className="mt-1 text-[20px] font-semibold leading-none tabular-nums">24</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                  Map pins, buttons, and typography update immediately.
                </span>
                <span className="pano-btn-primary inline-flex shrink-0 items-center rounded-[var(--radius-md)] px-3.5 py-2 text-[var(--text-caption-size)] font-semibold">
                  Get directions
                </span>
              </div>
            </div>
          </section>

          {/* Theme Mode */}
          <section className="space-y-3">
            <div className="space-y-0.5">
              <h2 className="pano-h3 text-[var(--color-text-primary)]">Theme mode</h2>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                Match your device or stay on light or dark surfaces.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Theme mode"
              className="grid grid-cols-3 gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1.5"
            >
              {THEME_OPTIONS.map((opt) => {
                const active = themePreference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setThemePreference(opt.value)}
                    className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accent Color (3 Palette Families x 8 Spectrum Swatches) */}
          <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="pano-h3 text-[var(--color-text-primary)]">Accent color</h2>
                <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                  Pick a palette mood, then choose from its 10-color spectrum.
                </p>
              </div>
              <span className="shrink-0 text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)]">
                {activeFamilyLabel} · {activeSwatch.name}
              </span>
            </div>

            {/* Palette family switcher */}
            <div
              role="tablist"
              aria-label="Palette style"
              className="grid grid-cols-3 gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1.5"
            >
              {PALETTE_FAMILIES.map((fam) => {
                const active = paletteFamily === fam.id;
                return (
                  <button
                    key={fam.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPaletteFamily(fam.id)}
                    className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {fam.label}
                  </button>
                );
              })}
            </div>

            {/* 10-color spectrum swatch grid (2 even rows of 5) */}
            <div
              role="radiogroup"
              aria-label={`${activeFamilyLabel} accent colors`}
              className="grid grid-cols-5 gap-1.5 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-2.5 sm:gap-2 sm:p-3"
            >
              {spectrumSwatches.map((swatch) => {
                const active = accentColor === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`${activeFamilyLabel} ${swatch.name}`}
                    title={swatch.name}
                    onClick={() => setAccentColor(swatch.id)}
                    className={`group flex min-h-[48px] min-w-[48px] flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] py-2 transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-surface)] shadow-[var(--shadow-sm)]'
                        : 'hover:bg-[var(--color-bg-muted)]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: swatch.swatchVar }}
                      className={`flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-on-primary)] transition-transform ${
                        active ? 'scale-105' : 'group-hover:scale-105'
                      }`}
                    >
                      {active && (
                        <Icon icon={PANO_ICONS.check} width={16} height={16} aria-hidden="true" />
                      )}
                    </span>
                    <span className="max-w-full truncate px-1 text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {swatch.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Font Size */}
          <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-3">
            <div className="space-y-0.5">
              <h2 className="pano-h3 text-[var(--color-text-primary)]">Text size</h2>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                Adjust readability across event titles, details, and menus.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Text size"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {FONT_SCALE_OPTIONS.map((opt) => {
                const active = fontScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFontScale(opt.id)}
                    className={`flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] px-3 py-3 transition-colors ${
                      active
                        ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]'
                    }`}
                  >
                    <span className={`font-semibold leading-none ${FONT_SAMPLE_PX[opt.id]}`}>
                      {opt.sampleLabel}
                    </span>
                    <span className="text-[var(--text-caption-size)] font-semibold">
                      {opt.label}
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {opt.percentLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Corner Style */}
          <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-3">
            <div className="space-y-0.5">
              <h2 className="pano-h3 text-[var(--color-text-primary)]">Corner style</h2>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                Tune how crisp or rounded search bars, buttons, and cards appear.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Corner style"
              className="grid grid-cols-3 gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1.5"
            >
              {CORNER_STYLE_OPTIONS.map((opt) => {
                const active = cornerStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setCornerStyle(opt.id)}
                    className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* List Density */}
          <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-3">
            <div className="space-y-0.5">
              <h2 className="pano-h3 text-[var(--color-text-primary)]">Event list density</h2>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                Choose between relaxed spacing or fitting more gatherings on screen.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Event list density"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {LIST_DENSITY_OPTIONS.map((opt) => {
                const active = listDensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setListDensity(opt.id)}
                    className={`flex min-h-[64px] items-center justify-between gap-3 rounded-[var(--radius-md)] px-4 py-3 text-left transition-colors ${
                      active
                        ? 'bg-[var(--color-primary-subtle)] text-[var(--color-text-primary)]'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-[var(--text-body-sm-size)] font-semibold">
                        {opt.label}
                      </span>
                      <span className="block text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                        {opt.description}
                      </span>
                    </span>
                    {active && (
                      <Icon
                        icon={PANO_ICONS.check}
                        width={18}
                        height={18}
                        className="shrink-0 text-[var(--color-primary-text)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Reduce Motion */}
          <section className="border-t border-[var(--color-border-divider)] pt-6">
            <div className="flex items-center justify-between gap-4 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-4 py-3.5">
              <div className="space-y-0.5 min-w-0">
                <p className="m-0 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                  Reduce motion
                </p>
                <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                  Skip animated map flights and sheet snap transitions for calmer browsing.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reduceMotion}
                aria-label="Reduce motion"
                onClick={() => setReduceMotion(!reduceMotion)}
                className="flex min-h-[48px] min-w-[54px] shrink-0 items-center justify-center rounded-[var(--radius-md)]"
              >
                <span
                  className={`relative inline-flex h-[32px] w-[54px] items-center rounded-[var(--radius-pill)] p-1 transition-colors ${
                    reduceMotion ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-bg-muted)]'
                  }`}
                >
                  <span
                    className={`h-6 w-6 rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-sm)] transition-transform ${
                      reduceMotion ? 'translate-x-[22px]' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>
          </section>

          {/* Reset to defaults */}
          <section className="border-t border-[var(--color-border-divider)] pt-6">
            <button
              type="button"
              onClick={handleReset}
              disabled={isDefault && themePreference === 'system'}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] disabled:opacity-45 transition-colors"
            >
              <Icon icon={PANO_ICONS.refresh} width={18} height={18} aria-hidden="true" />
              <span>Reset appearance to defaults</span>
            </button>
          </section>
        </main>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};
