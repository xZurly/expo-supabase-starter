import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, TextField } from '@/components';
import { normalizeTaskTitle, TASK_TITLE_MAX_LENGTH } from '@/lib/validation';
import { spacing } from '@/theme/tokens';

export type TaskComposerProps = {
  onSubmit: (title: string) => Promise<unknown>;
};

export function TaskComposer({ onSubmit }: TaskComposerProps) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const canSubmit = normalizeTaskTitle(title).length > 0;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await onSubmit(title);
      setTitle('');
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the task.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.field}>
        <TextField
          label="New task"
          placeholder="What needs doing?"
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={submit}
          returnKeyType="done"
          submitBehavior="submit"
          maxLength={TASK_TITLE_MAX_LENGTH}
          error={error}
        />
      </View>
      <Button
        title="Add"
        onPress={submit}
        disabled={!canSubmit}
        fullWidth={false}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  field: { flex: 1 },
  button: { minWidth: 72 },
});
