import { Banner, Button } from '@/components';
import type { SyncState } from '@/data/types';

export type SyncStatusProps = {
  sync: SyncState;
  onRetry: () => void;
};

/** Explains what is happening with sync. Renders nothing when all is well. */
export function SyncStatus({ sync, onRetry }: SyncStatusProps) {
  const pending = sync.pendingChanges === 1 ? '1 change' : `${sync.pendingChanges} changes`;

  if (sync.phase === 'offline') {
    return (
      <Banner
        tone="warning"
        message={
          sync.pendingChanges > 0
            ? `You're offline. ${pending} will sync when you reconnect.`
            : "You're offline. Changes are saved on this device."
        }
      />
    );
  }

  if (sync.phase === 'error') {
    return (
      <Banner
        tone="danger"
        message={`Sync failed: ${sync.error ?? 'unknown error'}`}
        action={<Button title="Retry" variant="ghost" fullWidth={false} onPress={onRetry} />}
      />
    );
  }

  return null;
}
