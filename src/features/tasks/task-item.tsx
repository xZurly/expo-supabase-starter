import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Checkbox, IconButton } from '@/components';
import type { Task } from '@/data/types';
import { useTheme } from '@/providers/theme-provider';
import { spacing } from '@/theme/tokens';

export type TaskItemProps = {
  task: Task;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
};

export const TaskItem = memo(function TaskItem({ task, onToggle, onDelete }: TaskItemProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Checkbox checked={task.completed} onChange={() => onToggle(task.id)} label={task.title} />
      <AppText
        style={[styles.title, task.completed && styles.completed]}
        tone={task.completed ? 'muted' : 'default'}>
        {task.title}
      </AppText>
      <IconButton
        icon="trash-outline"
        tone="danger"
        accessibilityLabel={`Delete ${task.title}`}
        onPress={() => onDelete(task.id)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: 56,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: { flex: 1 },
  completed: { textDecorationLine: 'line-through' },
});
