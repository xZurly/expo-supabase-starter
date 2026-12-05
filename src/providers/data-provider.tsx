import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import { deleteLocalStore, openLocalStore } from '@/data/open-store';
import { createSupabaseRemoteTasks } from '@/data/remote-tasks';
import { LAST_SYNCED_AT_KEY, SyncEngine } from '@/data/sync-engine';
import { TasksRepository } from '@/data/tasks-repository';
import type { LocalStore, RemoteTasks, SyncState, Task } from '@/data/types';
import { isNetworkAuthError } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type DataContextValue = {
  ready: boolean;
  tasks: Task[];
  sync: SyncState;
  repository: TasksRepository | null;
  syncNow: () => Promise<void>;
  /** Closes and permanently deletes this account's data on this device. */
  removeLocalData: () => Promise<void>;
};

const DataContext = createContext<DataContextValue | null>(null);

const INITIAL_SYNC: SyncState = {
  phase: 'idle',
  pendingChanges: 0,
  lastSyncedAt: null,
  error: null,
};

/** Wait this long after a local change before syncing, to batch quick edits. */
const SYNC_DEBOUNCE_MS = 750;

type DataProviderProps = PropsWithChildren<{
  userId: string;
  /** Injectable for tests and alternative storage engines. */
  openStore?: (userId: string) => Promise<LocalStore>;
  deleteStore?: (userId: string) => Promise<void>;
  remote?: RemoteTasks | null;
  createId?: () => string;
}>;

/**
 * Opens the signed-in account's local database and keeps it in sync.
 *
 * Mount it with `key={userId}` so switching accounts tears everything down and
 * starts fresh: no state, cache or open database handle survives a switch.
 */
export function DataProvider({
  children,
  userId,
  openStore = openLocalStore,
  deleteStore = deleteLocalStore,
  remote: remoteOverride,
  createId = Crypto.randomUUID,
}: DataProviderProps) {
  const [ready, setReady] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sync, setSync] = useState<SyncState>(INITIAL_SYNC);
  const [repository, setRepository] = useState<TasksRepository | null>(null);

  const storeRef = useRef<LocalStore | null>(null);
  const engineRef = useRef<SyncEngine | null>(null);
  const onlineRef = useRef(true);
  const closedRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repositoryRef = useRef<TasksRepository | null>(null);
  // Latest injected functions, so passing inline callbacks never reopens the store.
  const openStoreRef = useRef(openStore);
  const createIdRef = useRef(createId);
  useEffect(() => {
    openStoreRef.current = openStore;
    createIdRef.current = createId;
  });

  const remote = useMemo<RemoteTasks | null>(() => {
    if (remoteOverride !== undefined) return remoteOverride;
    return supabase ? createSupabaseRemoteTasks(supabase) : null;
  }, [remoteOverride]);

  const refresh = useCallback(async (repo: TasksRepository) => {
    if (closedRef.current) return;
    const [list, pending] = await Promise.all([repo.list(), repo.pendingChanges()]);
    if (closedRef.current) return;
    setTasks(list);
    setSync((current) => ({ ...current, pendingChanges: pending }));
  }, []);

  const runSync = useCallback(async () => {
    const engine = engineRef.current;
    const repo = repositoryRef.current;
    if (!engine || !repo || closedRef.current) return;
    if (!onlineRef.current) {
      setSync((current) => ({ ...current, phase: 'offline' }));
      return;
    }
    setSync((current) => ({ ...current, phase: 'syncing', error: null }));
    try {
      const result = await engine.sync();
      if (closedRef.current) return;
      repo.notifyRemoteChange();
      setSync((current) => ({
        ...current,
        phase: 'idle',
        lastSyncedAt: result.syncedAt,
        error: null,
      }));
    } catch (error) {
      if (closedRef.current) return;
      const offline = isNetworkAuthError(error);
      setSync((current) => ({
        ...current,
        phase: offline ? 'offline' : 'error',
        error: offline ? null : error instanceof Error ? error.message : String(error),
      }));
    }
  }, []);

  const scheduleSync = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void runSync();
    }, SYNC_DEBOUNCE_MS);
  }, [runSync]);

  // Open this account's store. Re-runs only when the account (or backend) changes.
  useEffect(() => {
    // `cancelled` is local to this run, so a slow open from a previous run
    // (for example under React Strict Mode) can never install its store.
    let cancelled = false;
    closedRef.current = false;
    let unsubscribe: (() => void) | null = null;

    (async () => {
      const store = await openStoreRef.current(userId);
      if (cancelled) {
        await store.close();
        return;
      }
      storeRef.current = store;
      const repo = new TasksRepository({ store, createId: () => createIdRef.current() });
      repositoryRef.current = repo;
      engineRef.current = remote ? new SyncEngine({ store, remote }) : null;

      unsubscribe = repo.subscribe((source) => {
        void refresh(repo);
        // Local edits schedule a sync; changes that came from a sync do not.
        if (source === 'local') scheduleSync();
      });

      const lastSyncedAt = await store.getMeta(LAST_SYNCED_AT_KEY);
      await refresh(repo);
      if (cancelled) return;
      setSync((current) => ({ ...current, lastSyncedAt }));
      setRepository(repo);
      setReady(true);
      void runSync();
    })().catch((error: unknown) => {
      if (cancelled) return;
      setSync((current) => ({
        ...current,
        phase: 'error',
        error: `Could not open local data: ${error instanceof Error ? error.message : String(error)}`,
      }));
      setReady(true);
    });

    return () => {
      cancelled = true;
      closedRef.current = true;
      unsubscribe?.();
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const store = storeRef.current;
      storeRef.current = null;
      engineRef.current = null;
      repositoryRef.current = null;
      void store?.close().catch(() => undefined);
    };
  }, [userId, remote, refresh, runSync, scheduleSync]);

  // Sync when connectivity returns and when the app comes to the foreground.
  useEffect(() => {
    const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      const cameOnline = online && !onlineRef.current;
      onlineRef.current = online;
      if (!online) setSync((current) => ({ ...current, phase: 'offline' }));
      if (cameOnline) void runSync();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void runSync();
    });
    return () => {
      unsubscribeNetInfo();
      appState.remove();
    };
  }, [runSync]);

  const removeLocalData = useCallback(async () => {
    closedRef.current = true;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const store = storeRef.current;
    storeRef.current = null;
    engineRef.current = null;
    repositoryRef.current = null;
    await store?.close();
    await deleteStore(userId);
    setTasks([]);
    setRepository(null);
  }, [deleteStore, userId]);

  const value = useMemo(
    () => ({ ready, tasks, sync, repository, syncNow: runSync, removeLocalData }),
    [ready, tasks, sync, repository, runSync, removeLocalData],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used inside <DataProvider>.');
  return context;
}
