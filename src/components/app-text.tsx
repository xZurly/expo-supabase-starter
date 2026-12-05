import { StyleSheet, Text, type TextProps } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { typography, type ThemeColors, type TypographyVariant } from '@/theme/tokens';

type Tone = 'default' | 'muted' | 'primary' | 'danger' | 'success';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  tone?: Tone;
  align?: 'left' | 'center' | 'right';
};

const toneColor = (colors: ThemeColors, tone: Tone) =>
  ({
    default: colors.text,
    muted: colors.textMuted,
    primary: colors.primary,
    danger: colors.danger,
    success: colors.success,
  })[tone];

/** Themed text. Use `variant` for size/weight and `tone` for colour. */
export function AppText({
  variant = 'body',
  tone = 'default',
  align,
  style,
  accessibilityRole,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const isHeading = variant === 'title' || variant === 'heading';
  return (
    <Text
      accessibilityRole={accessibilityRole ?? (isHeading ? 'header' : undefined)}
      style={[
        typography[variant],
        { color: toneColor(colors, tone) },
        align && { textAlign: align },
        styles.base,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  base: { flexShrink: 1 },
});
