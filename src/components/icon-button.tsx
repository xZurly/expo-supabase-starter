import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { radii } from '@/theme/tokens';

export type IconButtonProps = {
  icon: ComponentProps<typeof Ionicons>['name'];
  /** Required: icon-only buttons need a label for screen readers. */
  accessibilityLabel: string;
  onPress: () => void;
  tone?: 'default' | 'danger' | 'primary';
  disabled?: boolean;
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  tone = 'default',
  disabled = false,
}: IconButtonProps) {
  const { colors } = useTheme();
  const color = { default: colors.textMuted, danger: colors.danger, primary: colors.primary }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && { backgroundColor: colors.surfaceMuted },
        disabled && styles.disabled,
      ]}>
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
});
