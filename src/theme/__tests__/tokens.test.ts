import { colors, isThemePreference, resolveColorScheme } from '../tokens';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe('resolveColorScheme', () => {
  it('follows the system when the preference is "system"', () => {
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('light');
  });

  it('respects an explicit preference', () => {
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
    expect(resolveColorScheme('light', 'dark')).toBe('light');
  });

  it('validates stored preferences', () => {
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('blue')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});

describe.each(['light', 'dark'] as const)(
  '%s palette accessibility',
  (scheme: 'light' | 'dark') => {
    const palette = colors[scheme];

    it.each([
      ['text on background', palette.text, palette.background],
      ['text on surface', palette.text, palette.surface],
      ['muted text on background', palette.textMuted, palette.background],
      ['muted text on surface', palette.textMuted, palette.surface],
      ['button text on primary', palette.primaryText, palette.primary],
      ['button text on danger', palette.dangerText, palette.danger],
      ['danger text on surface', palette.danger, palette.surface],
    ])('%s meets WCAG AA (4.5:1)', (_label, foreground, background) => {
      expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
    });
  },
);
