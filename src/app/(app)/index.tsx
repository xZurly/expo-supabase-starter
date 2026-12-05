import { View, StyleSheet } from 'react-native';

import { TaskList } from '@/features/tasks/task-list';
import { useTheme } from '@/providers/theme-provider';

export default function TasksScreen() {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <TaskList />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
