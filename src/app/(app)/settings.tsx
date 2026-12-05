import Constants from 'expo-constants';
import { useState } from 'react';

import { AppText, Banner, Card, ListItem, Screen, SegmentedControl } from '@/components';
import { ProfileCard } from '@/features/profile/profile-card';
import { confirm } from '@/lib/confirm';
import { useAuth } from '@/providers/auth-provider';
import { useData } from '@/providers/data-provider';
import { useTheme } from '@/providers/theme-provider';
import type { ThemePreference } from '@/theme/tokens';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

function formatTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString();
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export default function SettingsScreen() {
  const { user, isOfflineSession, signOut } = useAuth();
  const { sync, syncNow, removeLocalData } = useData();
  const { preference, setPreference } = useTheme();
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    if (sync.pendingChanges > 0) {
      const ok = await confirm({
        title: 'Sign out?',
        message:
          sync.pendingChanges === 1
            ? "1 change hasn't synced yet. It stays on this device and syncs the next time you sign in with this account."
            : `${sync.pendingChanges} changes haven't synced yet. They stay on this device and sync the next time you sign in with this account.`,
        confirmLabel: 'Sign out',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await signOut();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutAndRemove = async () => {
    const lost =
      sync.pendingChanges > 0
        ? ` ${plural(sync.pendingChanges, 'unsynced change')} will be lost.`
        : ' Synced data stays safe in your account.';
    const ok = await confirm({
      title: 'Remove data from this device?',
      message: `This signs you out and deletes this account's local data from this device.${lost}`,
      confirmLabel: 'Remove and sign out',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await removeLocalData();
      await signOut();
    } finally {
      setBusy(false);
    }
  };

  const syncSubtitle =
    sync.phase === 'syncing'
      ? 'Syncing…'
      : sync.phase === 'offline'
        ? 'Offline'
        : sync.phase === 'error'
          ? `Failed: ${sync.error ?? 'unknown error'}`
          : `Last synced: ${formatTime(sync.lastSyncedAt)}`;

  return (
    <Screen scroll narrow edges={['left', 'right']}>
      {isOfflineSession ? (
        <Banner
          tone="warning"
          message="You're signed in offline. Your data is available on this device and will sync once you're back online."
        />
      ) : null}

      <Card title="Account" flush>
        <ListItem title="Email" subtitle={user?.email ?? 'Unknown'} />
      </Card>

      <ProfileCard />

      <Card title="Appearance">
        <SegmentedControl
          accessibilityLabel="Colour theme"
          options={THEME_OPTIONS}
          value={preference}
          onChange={setPreference}
        />
      </Card>

      <Card title="Sync" flush>
        <ListItem title="Sync now" subtitle={syncSubtitle} onPress={() => void syncNow()} />
        <ListItem
          title="Pending changes"
          subtitle={
            sync.pendingChanges === 0
              ? 'Everything is synced'
              : plural(sync.pendingChanges, 'change')
          }
          divider
        />
      </Card>

      <Card flush>
        <ListItem title="Sign out" onPress={busy ? undefined : handleSignOut} />
        <ListItem
          title="Sign out and remove data from this device"
          destructive
          divider
          onPress={busy ? undefined : handleSignOutAndRemove}
        />
      </Card>

      <AppText variant="caption" tone="muted" align="center">
        Version {Constants.expoConfig?.version ?? '1.0.0'}
      </AppText>
    </Screen>
  );
}
