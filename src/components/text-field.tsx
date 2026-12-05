import { forwardRef, useId, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { radii, spacing, typography } from '@/theme/tokens';

import { AppText } from './app-text';

export type TextFieldProps = TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
};

export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(
  function TextField({ label, error, hint, style, onFocus, onBlur, ...rest }, ref) {
    const { colors, scheme } = useTheme();
    const [focused, setFocused] = useState(false);
    const id = useId();

    const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

    return (
      <View style={styles.container}>
        <AppText variant="label" nativeID={id}>
          {label}
        </AppText>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={scheme}
          selectionColor={colors.primary}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            typography.body,
            { color: colors.text, backgroundColor: colors.surface, borderColor },
            style,
          ]}
          {...rest}
        />
        {error ? (
          <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : hint ? (
          <AppText variant="caption" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: { gap: spacing.xs, alignSelf: 'stretch' },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderRadius: radii.md,
  },
});
