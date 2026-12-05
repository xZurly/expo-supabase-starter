import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/providers/theme-provider';
import { radii } from '@/theme/tokens';

export type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Read by screen readers, e.g. the task title. */
  label: string;
  disabled?: boolean;
};

export function Checkbox({ checked, onChange, label, disabled = false }: CheckboxProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      hitSlop={12}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [
        styles.box,
        {
          borderColor: checked ? colors.primary : colors.border,
          backgroundColor: checked ? colors.primary : 'transparent',
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      {checked ? <Ionicons name="checkmark" size={18} color={colors.primaryText} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 26,
    height: 26,
    borderRadius: radii.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
