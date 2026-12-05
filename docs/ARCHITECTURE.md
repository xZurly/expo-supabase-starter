# Architecture

This document explains how the starter works and why it is built this way. Read it before changing
auth, storage or sync.

- [Authentication](#authentication)
- [Secure session storage](#secure-session-storage)
- [Staying signed in offline](#staying-signed-in-offline)
- [Account-specific local data](#account-specific-local-data)
- [Offline-first sync](#offline-first-sync)
- [Row Level Security](#row-level-security)
- [Theming](#theming)
- [Adding a synced table](#adding-a-synced-table)

---

## Authentication

**Files:** `src/providers/auth-provider.tsx`, `src/app/(auth)/*`, `src/app/_layout.tsx`

1. `sign-in.tsx` validates the email and calls `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })`.
   Supabase emails a code. New users are created on the spot, so one screen handles sign-up and sign-in.
2. `verify.tsx` collects the code and calls `verifyOtp({ email, token, type: 'email' })`. On success
   Supabase persists the session and emits `SIGNED_IN`.
3. `AuthProvider` exposes `status: 'loading' | 'signedIn' | 'signedOut'`. The root layout uses
   **protected routes**, so the auth state alone decides which screens exist:

   ```tsx
   <Stack.Protected guard={status === 'signedIn'}>
     <Stack.Screen name="(app)" />
   </Stack.Protected>
   <Stack.Protected guard={status !== 'signedIn'}>
     <Stack.Screen name="(auth)" />
   </Stack.Protected>
   ```

   No screen ever calls `router.replace('/home')` after sign-in. Navigation follows the state.

**Sign-out** uses `scope: 'local'`, which ends only this device's session. If the device is offline
the server call fails, so the provider also deletes the stored session itself. Nothing that could
restore the session stays behind.

**Invite-only apps:** set `shouldCreateUser: false` in `auth-provider.tsx` and turn off sign-ups in
Supabase.

---

## Secure session storage

**Files:** `src/lib/secure-storage.ts`, `src/lib/secure-store-backend.ts`, `src/lib/supabase.ts`

Supabase Auth persists a JSON session (access token, refresh token, user) through a pluggable
`storage` adapter. Many examples use AsyncStorage or SQLite-backed `localStorage`, which store the
refresh token in plain text inside the app sandbox.

This starter stores it with `expo-secure-store` instead:

- **iOS:** Keychain, with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. The token is readable in the
  background after the first unlock (so refresh works) and is never restored onto another device
  from a backup.
- **Android:** Values are encrypted with a key held in the Android Keystore. The config plugin's
  `configureAndroidBackup` keeps them out of Auto Backup.

Some platform versions reject secure-store values above about 2 KB, and sessions are often larger.
`createChunkedStorage` splits each value into 600-character chunks (under 2 KB even for 3-byte
characters) stored under `key.0`, `key.1`, … plus a `key.chunks` count. It:

- never splits a UTF-16 surrogate pair (so emoji in user metadata survive),
- removes leftover chunks when a value shrinks,
- treats a missing or corrupted chunk as "no session" instead of returning broken JSON.

On **web** the same adapter writes to `localStorage` (`secure-store-backend.web.ts`), because
browsers have no hardware-backed store.

---

## Staying signed in offline

Access tokens expire after about an hour. If the app launches offline with an expired token,
`supabase.auth.getSession()` can't refresh it and returns no session together with a network error.
A naive app would then sign the user out, even though they have data on the device.

`AuthProvider` handles this case. When `getSession()` fails with a **network** error
(`isNetworkAuthError`), it reads the stored session directly (`readPersistedSession`) and treats the
user as signed in, with `isOfflineSession: true`. Local data stays available and edits are queued.
Once the network returns, Supabase's auto-refresh (started in `supabase.ts` while the app is in the
foreground) refreshes the token and emits `TOKEN_REFRESHED`. The provider then switches back to a
normal session and sync resumes.

If the refresh token itself is **rejected** (revoked, or the user was deleted), Supabase emits
`SIGNED_OUT` and the user is signed out as expected.

---

## Account-specific local data

**Files:** `src/data/user-scope.ts`, `src/data/open-store*.ts`, `src/providers/data-provider.tsx`

Every piece of user data on the device is namespaced by the Supabase user id:

- **Native:** one SQLite file per account: `user-<uuid>.db`.
- **Web:** one `localStorage` key per account: `expo-supabase-starter.user.<uuid>.store`.

The user id is validated as a UUID before it is used in a file name, so it can never be used to
build an arbitrary path.

Isolation is enforced in four layers:

1. **Separate databases.** Accounts never share a table.
2. **Fresh providers.** `(app)/_layout.tsx` renders `<DataProvider key={user.id}>`. When the account
   changes, React unmounts the old provider, which closes its database and drops all state, and
   mounts a new one.
3. **Store-level checks.** Stores refuse to save a row for another user and ignore pulled rows that
   belong to another user, even if a misconfigured backend sends them.
4. **Server-side RLS.** The server only ever returns the caller's rows.

**Sign-out options** (Settings):

- **Sign out** keeps the account's local database, so unsynced changes are preserved and sync the
  next time that account signs in. Other accounts on the device can't see it.
- **Sign out and remove data from this device** closes and deletes the database first. Use this on
  shared devices.

---

## Offline-first sync

**Files:** `src/data/tasks-repository.ts`, `src/data/sync-engine.ts`, `src/data/remote-tasks.ts`

### Writes

`TasksRepository` is the only write path the UI uses. Every write:

1. builds the new row with a **client-generated UUID** (so rows can be created offline),
2. sets `updatedAt` to a local timestamp that always moves forward (even within one millisecond),
3. saves it locally with `dirty = 1`,
4. notifies listeners. The UI refreshes immediately and a sync is scheduled 750 ms later, so quick
   edits are batched.

Deletes are **soft**: `deleted_at` is set and the row is synced like any other change. Once the
server has the tombstone, the local copy is removed.

### Sync cycle

`SyncEngine.sync()` runs **push, then pull**:

**Push:** send all dirty rows (in batches) with an upsert. The server's trigger assigns
`updated_at`. For each saved row, `markSynced(id, pushedUpdatedAt, serverUpdatedAt)` clears the dirty
flag, but **only if the row hasn't changed locally since it was sent**. An edit made while a push is
in flight therefore stays dirty and goes out in the next sync.

**Pull:** fetch rows with `updated_at >= cursor` ordered by `updated_at, id`, page by page. The
cursor is the newest server timestamp seen, re-read with a 5-second overlap to tolerate rows committed
slightly out of order. Applying a row is idempotent, so the overlap only costs a little bandwidth.
Rows with unpushed local edits are skipped, so a pull never overwrites them.

Sync runs on launch, when connectivity returns (NetInfo), when the app returns to the foreground,
after local edits (debounced) and on pull-to-refresh. Calls are **single-flight**: a call made during a
running sync shares it and schedules one follow-up run.

### Conflicts

Resolution is **last write to reach the server wins**, per row. Example: device A edits a task
offline, device B edits the same task online, and then A reconnects. A's version wins because it
reached the server last. This is predictable and fine for personal data. For collaborative data,
consider:

- field-level merges (store per-field timestamps),
- server-side checks (reject writes whose base version is stale, using a trigger),
- CRDT-based tools.

### Timestamps

Server timestamps come from `clock_timestamp()`, which is unique per row even within a bulk upsert.
They are normalised to millisecond-precision UTC ISO strings (`normalizeTimestamp`) so that they
compare correctly as strings on every JavaScript engine.

### Tombstone housekeeping

Soft-deleted rows accumulate on the server. The migration includes an optional cleanup query
(delete tombstones older than 90 days) that you can schedule with `pg_cron`. Devices offline for
longer than the retention window won't learn about those deletions.

---

## Row Level Security

**Files:** `supabase/migrations/*.sql`, `supabase/tests/database/rls.test.sql`

The publishable key ships in every copy of your app. Anyone can extract it and call your API
directly, so **RLS is the security boundary**, not the app.

Patterns demonstrated:

| Table      | Pattern                                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles` | One row per user, created by a `security definer` trigger on `auth.users`. Users can read and update **only their own row**, and only the `display_name` column (column-level grant). |
| `tasks`    | Full CRUD on own rows. `user_id` defaults to `auth.uid()`, `WITH CHECK` prevents writing rows for, or handing rows to, another user, and a trigger owns `updated_at`.                 |

Practices worth copying:

- `(select auth.uid())` instead of `auth.uid()` in policies, so it's evaluated once per query and not
  once per row.
- Policies scoped `to authenticated`, and explicit `revoke`/`grant` so the anonymous role gets nothing.
- `set search_path = ''` on functions, and `revoke execute` on `security definer` functions.
- An index matching the sync query: `(user_id, updated_at, id)`.

`npm run db:test` runs pgTAP tests that act as two different users and an anonymous caller. They
verify that cross-user reads, updates, deletes, upsert takeovers and ownership changes all fail.
Add a test for every policy you write.

---

## Theming

**Files:** `src/theme/tokens.ts`, `src/providers/theme-provider.tsx`

- `ThemePreference` is `'system' | 'light' | 'dark'`. It's stored per device and resolved against
  the OS setting with `resolveColorScheme`.
- `useTheme()` returns `{ scheme, colors, preference, setPreference }`.
- The provider also feeds Expo Router's navigation theme, so headers and tab bars match.
- `tokens.test.ts` checks WCAG AA contrast for both palettes.

---

## Adding a synced table

Say you're adding `notes`:

1. **Migration** (`npx supabase migration new notes`): copy the shape of `tasks`, with a `uuid` id,
   `user_id default auth.uid()`, `updated_at` set by the `set_updated_at` trigger (`before insert or update`),
   `deleted_at`, an index on `(user_id, updated_at, id)`, four RLS policies and explicit grants.
2. **pgTAP tests:** copy the tasks section of `rls.test.sql`.
3. **Types:** `npm run db:types`.
4. **Local schema:** append a new entry to `MIGRATIONS` in `sqlite-store.ts`. Never edit shipped
   entries, because existing installs have already run them.
5. **Store, remote and engine:** generalise `LocalStore`, `RemoteTasks` and `SyncEngine` over an
   entity type, or copy them for `notes`. The contract tests in `src/test-utils/local-store-contract.ts`
   show the behaviour each store must keep.
6. **Repository + UI:** add a `NotesRepository` and expose it from `DataProvider`.
