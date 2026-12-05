import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { spacing } from '@/theme/tokens';

import { AppText } from './app-text';

export type ListItemProps = {
  title: string;
  subtitle?: string | null;
  /** Shown on the right; defaults to a chevron when `onPress` is set. */
  accessory?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  /** Draws a divider above the row (for every row but the first). */
  divider?: boolean;
};

export function ListItem({
  title,
  subtitle,
  accessory,
  onPress,
  destructive,
  divider,
}: ListItemProps) {
  const { colors } = useTheme();
  const content = (
    <>
      <View style={styles.text}>
        <AppText tone={destructive ? 'danger' : 'default'}>{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {accessory ??
        (onPress && !destructive ? (
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        ) : null)}
    </>
  );

  const rowStyle = [
    styles.row,
    divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  ];

  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  text: { flex: 1, gap: 2 },
});
