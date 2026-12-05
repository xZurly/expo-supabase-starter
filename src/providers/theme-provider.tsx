import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { useColorScheme } from 'react-native';

import { secureStoreBackend } from '@/lib/secure-store-backend';
import type { KeyValueBackend } from '@/lib/secure-storage';
import {
  colors,
  isThemePreference,
  resolveColorScheme,
  type ColorScheme,
  type ThemeColors,
  type ThemePreference,
} from '@/theme/tokens';

const PREFERENCE_KEY = 'app.theme.preference';

type ThemeContextValue = {
  scheme: ColorScheme;
  colors: ThemeColors;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

type ThemeProviderProps = PropsWithChildren<{
  /** Where the preference is saved. It is a device setting, not account data. */
  storage?: KeyValueBackend;
  initialPreference?: ThemePreference;
}>;

export function ThemeProvider({
  children,
  storage = secureStoreBackend,
  initialPreference = 'system',
}: ThemeProviderProps) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);

  useEffect(() => {
    let active = true;
    storage
      .getItem(PREFERENCE_KEY)
      .then((saved) => {
        if (active && isThemePreference(saved)) setPreferenceState(saved);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [storage]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      setPreferenceState(next);
      storage.setItem(PREFERENCE_KEY, next).catch(() => undefined);
    },
    [storage],
  );

  const scheme = resolveColorScheme(preference, system);
  const palette = colors[scheme];

  const value = useMemo(
    () => ({ scheme, colors: palette, preference, setPreference }),
    [scheme, palette, preference, setPreference],
  );

  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.background,
        card: palette.surface,
        text: palette.text,
        border: palette.border,
        notification: palette.danger,
      },
    };
  }, [scheme, palette]);

  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navigationTheme}>{children}</NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>.');
  return context;
}
