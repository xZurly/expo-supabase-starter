import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { radii, spacing } from '@/theme/tokens';

import { AppText } from './app-text';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

const icons: Record<BannerTone, ComponentProps<typeof Ionicons>['name']> = {
  info: 'information-circle',
  success: 'checkmark-circle',
  warning: 'cloud-offline',
  danger: 'alert-circle',
};

export type BannerProps = {
  tone?: BannerTone;
  message: string;
  action?: ReactNode;
};

/** A compact inline status message, announced to screen readers when it appears. */
export function Banner({ tone = 'info', message, action }: BannerProps) {
  const { colors } = useTheme();
  const accent = {
    info: colors.info,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
  }[tone];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.banner, { borderColor: accent, backgroundColor: colors.surface }]}>
      <Ionicons name={icons[tone]} size={20} color={accent} />
      <AppText variant="caption" style={styles.message}>
        {message}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderLeftWidth: 4,
  },
  message: { flex: 1 },
});
