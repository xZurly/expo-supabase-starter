import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { radii, spacing } from '@/theme/tokens';

import { AppText } from './app-text';

export type CardProps = PropsWithChildren<{
  title?: string;
  style?: StyleProp<ViewStyle>;
  /** Removes inner padding, e.g. for lists of rows. */
  flush?: boolean;
}>;

export function Card({ title, children, style, flush = false }: CardProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrapper}>
      {title ? (
        <AppText variant="label" tone="muted" style={styles.title}>
          {title.toUpperCase()}
        </AppText>
      ) : null}
      <View
        style={[
          styles.card,
          !flush && styles.padded,
          { backgroundColor: colors.surface, borderColor: colors.border },
          style,
        ]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm, alignSelf: 'stretch' },
  title: { paddingHorizontal: spacing.xs, letterSpacing: 0.5 },
  card: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  padded: { padding: spacing.lg, gap: spacing.md },
});
