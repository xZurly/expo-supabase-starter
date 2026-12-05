import { StyleSheet, View } from 'react-native';

import { AppText, Banner, Card, Screen } from '@/components';
import { useTheme } from '@/providers/theme-provider';
import { radii, spacing } from '@/theme/tokens';

type SetupRequiredProps = { problems: string[] };

/** Shown instead of crashing when the Supabase environment variables are missing or unsafe. */
export function SetupRequired({ problems }: SetupRequiredProps) {
  const { colors } = useTheme();
  return (
    <Screen scroll narrow>
      <AppText variant="title">Connect Supabase</AppText>
      <AppText tone="muted">
        This app needs a Supabase project before it can sign anyone in.
      </AppText>
      {problems.map((problem) => (
        <Banner key={problem} tone="danger" message={problem} />
      ))}
      <Card title="How to fix it">
        <AppText>1. Copy .env.example to .env.local</AppText>
        <AppText>2. Add your project URL and publishable key</AppText>
        <AppText>3. Restart the dev server with a clear cache:</AppText>
        <View style={[styles.code, { backgroundColor: colors.surfaceMuted }]}>
          <AppText variant="caption" style={styles.mono}>
            npx expo start --clear
          </AppText>
        </View>
        <AppText variant="caption" tone="muted">
          See the README for local development with the Supabase CLI.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { padding: spacing.md, borderRadius: radii.sm },
  mono: { fontFamily: 'monospace' },
});
