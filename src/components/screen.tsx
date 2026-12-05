import type { PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/providers/theme-provider';
import { spacing } from '@/theme/tokens';

export type ScreenProps = PropsWithChildren<{
  /** Wrap content in a ScrollView. Leave false for screens that own a FlatList. */
  scroll?: boolean;
  /** Safe-area edges to pad. Screens under a native header usually skip 'top'. */
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  /** Centres content and caps its width, which suits forms on tablets and web. */
  narrow?: boolean;
}>;

export function Screen({
  children,
  scroll = false,
  edges = ['top', 'bottom', 'left', 'right'],
  contentStyle,
  narrow = false,
}: ScreenProps) {
  const { colors } = useTheme();
  const content = (
    <View style={[styles.content, narrow && styles.narrow, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive">
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flex: 1, padding: spacing.lg, gap: spacing.lg },
  narrow: { width: '100%', maxWidth: 480, alignSelf: 'center' },
});
