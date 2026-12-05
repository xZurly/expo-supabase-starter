import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { sanitizeOtp } from '@/lib/validation';
import { useTheme } from '@/providers/theme-provider';
import { radii, spacing } from '@/theme/tokens';

import { AppText } from './app-text';

export type OtpInputProps = {
  value: string;
  onChangeText: (value: string) => void;
  length: number;
  /** Called once all digits are entered. */
  onComplete?: (code: string) => void;
  error?: boolean;
  autoFocus?: boolean;
  editable?: boolean;
};

/**
 * One real TextInput behind a row of digit boxes. Using a single input keeps
 * paste, autofill ("one-time-code") and screen readers working properly.
 */
export function OtpInput({
  value,
  onChangeText,
  length,
  onComplete,
  error = false,
  autoFocus = true,
  editable = true,
}: OtpInputProps) {
  const { colors, scheme } = useTheme();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const handleChange = (text: string) => {
    const next = sanitizeOtp(text, length);
    onChangeText(next);
    if (next.length === length && next !== value) onComplete?.(next);
  };

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessible={false}
      style={styles.container}>
      <View style={styles.boxes}>
        {Array.from({ length }, (_, index) => {
          const digit = value[index] ?? '';
          const isActive = editable && index === Math.min(value.length, length - 1);
          return (
            <View
              key={index}
              style={[
                styles.box,
                {
                  backgroundColor: colors.surface,
                  borderColor: error ? colors.danger : isActive ? colors.primary : colors.border,
                },
              ]}>
              <AppText variant="heading">{digit}</AppText>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        testID="otp-input"
        value={value}
        onChangeText={handleChange}
        maxLength={length}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus={autoFocus}
        editable={editable}
        keyboardAppearance={scheme}
        caretHidden
        accessibilityLabel={`Verification code, ${length} digits`}
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch' },
  boxes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    pointerEvents: 'none',
  },
  box: {
    flex: 1,
    aspectRatio: 0.85,
    maxWidth: 56,
    borderWidth: 1.5,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.02,
    color: 'transparent',
  },
});
