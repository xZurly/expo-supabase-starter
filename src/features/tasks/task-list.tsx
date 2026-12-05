import { useCallback } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components';
import { useData } from '@/providers/data-provider';
import { useTheme } from '@/providers/theme-provider';
import { spacing } from '@/theme/tokens';

import { SyncStatus } from './sync-status';
import { TaskComposer } from './task-composer';
import { TaskItem } from './task-item';

/**
 * The example feature: an offline-first task list. Everything is read from and
 * written to the local store, and synced in the background.
 */
export function TaskList() {
  const { ready, tasks, sync, repository, syncNow } = useData();
  const { colors } = useTheme();

  const handleToggle = useCallback(
    (id: string) => {
      repository?.toggle(id).catch(console.warn);
    },
    [repository],
  );
  const handleDelete = useCallback(
    (id: string) => {
      repository?.remove(id).catch(console.warn);
    },
    [repository],
  );
  const handleCreate = useCallback(
    async (title: string) => {
      if (!repository) throw new Error('Local data is not ready yet.');
      await repository.create(title);
    },
    [repository],
  );

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} accessibilityLabel="Loading tasks" />
      </View>
    );
  }

  return (
    <FlatList
      data={tasks}
      keyExtractor={(task) => task.id}
      renderItem={({ item }) => (
        <TaskItem task={item} onToggle={handleToggle} onDelete={handleDelete} />
      )}
      ListHeaderComponent={
        <View style={styles.header}>
          <SyncStatus sync={sync} onRetry={() => void syncNow()} />
          <TaskComposer onSubmit={handleCreate} />
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          icon="checkbox-outline"
          title="No tasks yet"
          message="Add one above. It's saved on this device first, so it works offline too."
        />
      }
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={sync.phase === 'syncing'}
          onRefresh={() => void syncNow()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  header: { gap: spacing.md, marginBottom: spacing.lg },
  separator: { height: spacing.sm },
});
