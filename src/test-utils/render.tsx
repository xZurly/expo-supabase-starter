import { render } from '@testing-library/react-native';
import type { PropsWithChildren, ReactElement } from 'react';

import { createMemoryBackend } from '@/lib/secure-storage';
import { ThemeProvider } from '@/providers/theme-provider';
import type { ThemePreference } from '@/theme/tokens';

/**
 * Renders UI inside the providers every screen expects. Uses RNTL's `wrapper`
 * option so `rerender()` keeps the providers in place.
 */
export function renderWithTheme(ui: ReactElement, preference: ThemePreference = 'light') {
  const storage = createMemoryBackend();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <ThemeProvider storage={storage} initialPreference={preference}>
        {children}
      </ThemeProvider>
    );
  }
  return render(ui, { wrapper: Wrapper });
}
