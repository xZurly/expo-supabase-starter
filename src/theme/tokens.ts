/**
 * Design tokens. Change these to re-skin the whole app.
 * Colours meet WCAG AA contrast for text on their intended backgrounds.
 */

export type ColorScheme = 'light' | 'dark';
export type ThemePreference = ColorScheme | 'system';

export type ThemeColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  danger: string;
  dangerText: string;
  success: string;
  warning: string;
  info: string;
};

export const colors: Record<ColorScheme, ThemeColors> = {
  light: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceMuted: '#F1F5F9',
    border: '#E2E8F0',
    text: '#0F172A',
    textMuted: '#475569',
    primary: '#0F766E',
    primaryText: '#FFFFFF',
    danger: '#B91C1C',
    dangerText: '#FFFFFF',
    success: '#15803D',
    warning: '#B45309',
    info: '#1D4ED8',
  },
  dark: {
    background: '#0B1120',
    surface: '#111827',
    surfaceMuted: '#1F2937',
    border: '#334155',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    primary: '#2DD4BF',
    primaryText: '#042F2E',
    danger: '#F87171',
    dangerText: '#450A0A',
    success: '#4ADE80',
    warning: '#FBBF24',
    info: '#93C5FD',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Resolves the user's preference against the operating system's setting. */
export function resolveColorScheme(
  preference: ThemePreference,
  system: string | null | undefined,
): ColorScheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}
