import React, { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';

export type PaletteFamily = 'pastel' | 'vibrant' | 'grayscale';

export type AccentColorId =
  // Pastel spectrum (10)
  | 'pastel-rose'
  | 'pastel-coral'
  | 'pastel-ochre'
  | 'pastel-yellow'
  | 'pastel-olive'
  | 'pastel-sage'
  | 'pastel-teal'
  | 'pastel-sky'
  | 'pastel-lavender'
  | 'pastel-plum'
  // Vibrant spectrum (10)
  | 'vibrant-crimson'
  | 'vibrant-orange'
  | 'vibrant-gold'
  | 'vibrant-yellow'
  | 'vibrant-lime'
  | 'vibrant-emerald'
  | 'vibrant-cyan'
  | 'vibrant-cobalt'
  | 'vibrant-violet'
  | 'vibrant-magenta'
  // Grayscale spectrum (10)
  | 'grayscale-ink'
  | 'grayscale-charcoal'
  | 'grayscale-graphite'
  | 'grayscale-pewter'
  | 'grayscale-slate'
  | 'grayscale-steel'
  | 'grayscale-ash'
  | 'grayscale-warm'
  | 'grayscale-stone'
  | 'grayscale-espresso';

export type FontScale = 'compact' | 'default' | 'large' | 'xlarge';
export type CornerStyle = 'sharp' | 'default' | 'soft';
export type ListDensity = 'comfortable' | 'compact';

export interface AppearancePreferences {
  paletteFamily: PaletteFamily;
  accentColor: AccentColorId;
  fontScale: FontScale;
  cornerStyle: CornerStyle;
  listDensity: ListDensity;
  reduceMotion: boolean;
}

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  paletteFamily: 'vibrant',
  accentColor: 'vibrant-yellow',
  fontScale: 'default',
  cornerStyle: 'default',
  listDensity: 'comfortable',
  reduceMotion: false,
};

export interface AccentSwatchOption {
  id: AccentColorId;
  family: PaletteFamily;
  name: string;
  swatchVar: string;
}

export const PALETTE_FAMILIES: Array<{ id: PaletteFamily; label: string }> = [
  { id: 'pastel', label: 'Pastel' },
  { id: 'vibrant', label: 'Vibrant' },
  { id: 'grayscale', label: 'Grayscale' },
];

export const PALETTE_SPECTRUM: Record<PaletteFamily, AccentSwatchOption[]> = {
  pastel: [
    { id: 'pastel-rose', family: 'pastel', name: 'Rose', swatchVar: 'var(--swatch-pastel-rose)' },
    { id: 'pastel-coral', family: 'pastel', name: 'Terracotta', swatchVar: 'var(--swatch-pastel-coral)' },
    { id: 'pastel-ochre', family: 'pastel', name: 'Ochre', swatchVar: 'var(--swatch-pastel-ochre)' },
    { id: 'pastel-yellow', family: 'pastel', name: 'Butter', swatchVar: 'var(--swatch-pastel-yellow)' },
    { id: 'pastel-olive', family: 'pastel', name: 'Pistachio', swatchVar: 'var(--swatch-pastel-olive)' },
    { id: 'pastel-sage', family: 'pastel', name: 'Sage', swatchVar: 'var(--swatch-pastel-sage)' },
    { id: 'pastel-teal', family: 'pastel', name: 'Eucalyptus', swatchVar: 'var(--swatch-pastel-teal)' },
    { id: 'pastel-sky', family: 'pastel', name: 'Slate Blue', swatchVar: 'var(--swatch-pastel-sky)' },
    { id: 'pastel-lavender', family: 'pastel', name: 'Wisteria', swatchVar: 'var(--swatch-pastel-lavender)' },
    { id: 'pastel-plum', family: 'pastel', name: 'Dusty Plum', swatchVar: 'var(--swatch-pastel-plum)' },
  ],
  vibrant: [
    { id: 'vibrant-crimson', family: 'vibrant', name: 'Crimson', swatchVar: 'var(--swatch-vibrant-crimson)' },
    { id: 'vibrant-orange', family: 'vibrant', name: 'Tangerine', swatchVar: 'var(--swatch-vibrant-orange)' },
    { id: 'vibrant-gold', family: 'vibrant', name: 'Marigold', swatchVar: 'var(--swatch-vibrant-gold)' },
    { id: 'vibrant-yellow', family: 'vibrant', name: 'Yellow', swatchVar: 'var(--swatch-vibrant-yellow)' },
    { id: 'vibrant-lime', family: 'vibrant', name: 'Lime', swatchVar: 'var(--swatch-vibrant-lime)' },
    { id: 'vibrant-emerald', family: 'vibrant', name: 'Emerald', swatchVar: 'var(--swatch-vibrant-emerald)' },
    { id: 'vibrant-cyan', family: 'vibrant', name: 'Teal', swatchVar: 'var(--swatch-vibrant-cyan)' },
    { id: 'vibrant-cobalt', family: 'vibrant', name: 'Cobalt', swatchVar: 'var(--swatch-vibrant-cobalt)' },
    { id: 'vibrant-violet', family: 'vibrant', name: 'Violet', swatchVar: 'var(--swatch-vibrant-violet)' },
    { id: 'vibrant-magenta', family: 'vibrant', name: 'Magenta', swatchVar: 'var(--swatch-vibrant-magenta)' },
  ],
  grayscale: [
    { id: 'grayscale-ink', family: 'grayscale', name: 'Ink', swatchVar: 'var(--swatch-grayscale-ink)' },
    { id: 'grayscale-charcoal', family: 'grayscale', name: 'Charcoal', swatchVar: 'var(--swatch-grayscale-charcoal)' },
    { id: 'grayscale-graphite', family: 'grayscale', name: 'Graphite', swatchVar: 'var(--swatch-grayscale-graphite)' },
    { id: 'grayscale-pewter', family: 'grayscale', name: 'Pewter', swatchVar: 'var(--swatch-grayscale-pewter)' },
    { id: 'grayscale-slate', family: 'grayscale', name: 'Cool Slate', swatchVar: 'var(--swatch-grayscale-slate)' },
    { id: 'grayscale-steel', family: 'grayscale', name: 'Steel', swatchVar: 'var(--swatch-grayscale-steel)' },
    { id: 'grayscale-ash', family: 'grayscale', name: 'Sage Gray', swatchVar: 'var(--swatch-grayscale-ash)' },
    { id: 'grayscale-warm', family: 'grayscale', name: 'Warm Gray', swatchVar: 'var(--swatch-grayscale-warm)' },
    { id: 'grayscale-stone', family: 'grayscale', name: 'Stone', swatchVar: 'var(--swatch-grayscale-stone)' },
    { id: 'grayscale-espresso', family: 'grayscale', name: 'Espresso', swatchVar: 'var(--swatch-grayscale-espresso)' },
  ],
};

export const ALL_ACCENT_SWATCHES: AccentSwatchOption[] = [
  ...PALETTE_SPECTRUM.pastel,
  ...PALETTE_SPECTRUM.vibrant,
  ...PALETTE_SPECTRUM.grayscale,
];

export function getAccentSwatch(id: AccentColorId): AccentSwatchOption {
  return (
    ALL_ACCENT_SWATCHES.find((s) => s.id === id) ??
    ALL_ACCENT_SWATCHES.find((s) => s.id === 'vibrant-yellow') ??
    PALETTE_SPECTRUM.vibrant[0]
  );
}

export const FONT_SCALE_OPTIONS: Array<{
  id: FontScale;
  label: string;
  sampleLabel: string;
  percentLabel: string;
}> = [
  { id: 'compact', label: 'Small', sampleLabel: 'Aa', percentLabel: '90%' },
  { id: 'default', label: 'Default', sampleLabel: 'Aa', percentLabel: '100%' },
  { id: 'large', label: 'Large', sampleLabel: 'Aa', percentLabel: '112%' },
  { id: 'xlarge', label: 'Extra large', sampleLabel: 'Aa', percentLabel: '125%' },
];

export const CORNER_STYLE_OPTIONS: Array<{
  id: CornerStyle;
  label: string;
  description: string;
}> = [
  { id: 'sharp', label: 'Crisp', description: 'Subtle tight corners' },
  { id: 'default', label: 'Balanced', description: 'Clean everyday radius' },
  { id: 'soft', label: 'Soft', description: 'Generous rounded corners' },
];

export const LIST_DENSITY_OPTIONS: Array<{
  id: ListDensity;
  label: string;
  description: string;
}> = [
  { id: 'comfortable', label: 'Comfortable', description: 'Airy spacing and larger thumbnails' },
  { id: 'compact', label: 'Compact', description: 'More events visible on screen at once' },
];

const STORAGE_KEY = 'pano_appearance_v2';
const LEGACY_STORAGE_KEY = 'pano_appearance_v1';

const VALID_FAMILIES = new Set<PaletteFamily>(['pastel', 'vibrant', 'grayscale']);
const VALID_ACCENTS = new Set<AccentColorId>(ALL_ACCENT_SWATCHES.map((s) => s.id));
const VALID_FONT_SCALES = new Set<FontScale>(['compact', 'default', 'large', 'xlarge']);
const VALID_CORNERS = new Set<CornerStyle>(['sharp', 'default', 'soft']);
const VALID_DENSITIES = new Set<ListDensity>(['comfortable', 'compact']);

function loadStoredAppearance(): AppearancePreferences {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppearancePreferences>;
      const accentColor =
        parsed.accentColor && VALID_ACCENTS.has(parsed.accentColor)
          ? parsed.accentColor
          : DEFAULT_APPEARANCE.accentColor;
      const swatch = getAccentSwatch(accentColor);
      const paletteFamily =
        parsed.paletteFamily && VALID_FAMILIES.has(parsed.paletteFamily)
          ? parsed.paletteFamily
          : swatch.family;

      return {
        paletteFamily,
        accentColor,
        fontScale:
          parsed.fontScale && VALID_FONT_SCALES.has(parsed.fontScale)
            ? parsed.fontScale
            : DEFAULT_APPEARANCE.fontScale,
        cornerStyle:
          parsed.cornerStyle && VALID_CORNERS.has(parsed.cornerStyle)
            ? parsed.cornerStyle
            : DEFAULT_APPEARANCE.cornerStyle,
        listDensity:
          parsed.listDensity && VALID_DENSITIES.has(parsed.listDensity)
            ? parsed.listDensity
            : DEFAULT_APPEARANCE.listDensity,
        reduceMotion: Boolean(parsed.reduceMotion),
      };
    }

    // Carry over non-color layout preferences from v1 while letting Vibrant Yellow become the new default
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<AppearancePreferences>;
      return {
        ...DEFAULT_APPEARANCE,
        fontScale:
          legacy.fontScale && VALID_FONT_SCALES.has(legacy.fontScale)
            ? legacy.fontScale
            : DEFAULT_APPEARANCE.fontScale,
        cornerStyle:
          legacy.cornerStyle && VALID_CORNERS.has(legacy.cornerStyle)
            ? legacy.cornerStyle
            : DEFAULT_APPEARANCE.cornerStyle,
        listDensity:
          legacy.listDensity && VALID_DENSITIES.has(legacy.listDensity)
            ? legacy.listDensity
            : DEFAULT_APPEARANCE.listDensity,
        reduceMotion: Boolean(legacy.reduceMotion),
      };
    }

    return DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function saveStoredAppearance(prefs: AppearancePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function applyAppearanceToDocument(prefs: AppearancePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-accent', prefs.accentColor);
  root.setAttribute('data-font-scale', prefs.fontScale);
  root.setAttribute('data-radius', prefs.cornerStyle);
  root.setAttribute('data-density', prefs.listDensity);
  if (prefs.reduceMotion) {
    root.setAttribute('data-motion', 'reduce');
  } else {
    root.removeAttribute('data-motion');
  }
}

interface AppearanceContextValue extends AppearancePreferences {
  setPaletteFamily: (family: PaletteFamily) => void;
  setAccentColor: (accentColor: AccentColorId) => void;
  setFontScale: (fontScale: FontScale) => void;
  setCornerStyle: (cornerStyle: CornerStyle) => void;
  setListDensity: (listDensity: ListDensity) => void;
  setReduceMotion: (reduceMotion: boolean) => void;
  resetAppearance: () => void;
  isDefault: boolean;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<AppearancePreferences>(() => loadStoredAppearance());

  useLayoutEffect(() => {
    applyAppearanceToDocument(prefs);
  }, [prefs]);

  const updateAndPersist = useCallback(
    (updater: (prev: AppearancePreferences) => AppearancePreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        saveStoredAppearance(next);
        return next;
      });
    },
    [],
  );

  const setPaletteFamily = useCallback(
    (family: PaletteFamily) => {
      updateAndPersist((prev) => {
        const currentList = PALETTE_SPECTRUM[prev.paletteFamily];
        const currentIndex = Math.max(
          0,
          currentList.findIndex((s) => s.id === prev.accentColor),
        );
        const nextList = PALETTE_SPECTRUM[family];
        const nextAccent = nextList[currentIndex]?.id ?? nextList[0].id;
        return {
          ...prev,
          paletteFamily: family,
          accentColor: nextAccent,
        };
      });
    },
    [updateAndPersist],
  );

  const setAccentColor = useCallback(
    (accentColor: AccentColorId) => {
      const swatch = getAccentSwatch(accentColor);
      updateAndPersist((prev) => ({
        ...prev,
        paletteFamily: swatch.family,
        accentColor,
      }));
    },
    [updateAndPersist],
  );

  const setFontScale = useCallback(
    (fontScale: FontScale) => {
      updateAndPersist((prev) => ({ ...prev, fontScale }));
    },
    [updateAndPersist],
  );

  const setCornerStyle = useCallback(
    (cornerStyle: CornerStyle) => {
      updateAndPersist((prev) => ({ ...prev, cornerStyle }));
    },
    [updateAndPersist],
  );

  const setListDensity = useCallback(
    (listDensity: ListDensity) => {
      updateAndPersist((prev) => ({ ...prev, listDensity }));
    },
    [updateAndPersist],
  );

  const setReduceMotion = useCallback(
    (reduceMotion: boolean) => {
      updateAndPersist((prev) => ({ ...prev, reduceMotion }));
    },
    [updateAndPersist],
  );

  const resetAppearance = useCallback(() => {
    setPrefs(DEFAULT_APPEARANCE);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  }, []);

  const isDefault =
    prefs.paletteFamily === DEFAULT_APPEARANCE.paletteFamily &&
    prefs.accentColor === DEFAULT_APPEARANCE.accentColor &&
    prefs.fontScale === DEFAULT_APPEARANCE.fontScale &&
    prefs.cornerStyle === DEFAULT_APPEARANCE.cornerStyle &&
    prefs.listDensity === DEFAULT_APPEARANCE.listDensity &&
    prefs.reduceMotion === DEFAULT_APPEARANCE.reduceMotion;

  return (
    <AppearanceContext.Provider
      value={{
        ...prefs,
        setPaletteFamily,
        setAccentColor,
        setFontScale,
        setCornerStyle,
        setListDensity,
        setReduceMotion,
        resetAppearance,
        isDefault,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
};

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error('useAppearance must be used inside AppearanceProvider');
  return ctx;
}
