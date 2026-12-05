# Expo Supabase Starter

[![CI](https://github.com/xZurly/expo-supabase-starter/actions/workflows/ci.yml/badge.svg)](https://github.com/xZurly/expo-supabase-starter/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
![Expo SDK 58](https://img.shields.io/badge/Expo%20SDK-58-000020.svg)

An open-source starter kit for building **offline-first** mobile apps with **Expo** and **Supabase**. It
includes the parts that usually take the longest to get right: passwordless sign-in, secure session
storage, local data kept separate for each account, background sync and Row Level Security that is
actually tested.

It's for independent developers who want a solid, readable foundation and not a framework. Every
part is plain TypeScript you can read in an afternoon and change to suit your app.

---

## Features

| Area                   | What you get                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Stack**              | Expo SDK 58, React Native 0.88, TypeScript (strict), Expo Router                                                                                                |
| **Auth**               | Email one-time codes (OTP) through Supabase Auth: no passwords, and the same flow handles sign-up                                                               |
| **Secure sessions**    | Sessions stored in the iOS Keychain or Android Keystore, chunked to stay under platform size limits and never written to plain-text storage                     |
| **Offline sign-in**    | Users stay signed in and keep working offline even after their access token expires; sync resumes when the token refreshes                                      |
| **Per-account data**   | Each account gets its own SQLite database file. Switching accounts on a device can never show another account's data                                            |
| **Offline-first**      | Writes go to SQLite first, then sync in the background: incremental pulls, batched pushes, soft deletes and retry when the device reconnects                    |
| **Row Level Security** | Example policies for two common patterns, least-privilege grants, and **pgTAP tests** that prove users can't read or change each other's data                   |
| **Theming**            | Light, dark and system modes with a persisted preference, WCAG AA-checked colour tokens and themed navigation                                                   |
| **Components**         | Accessible, themed building blocks: `Button`, `TextField`, `OtpInput`, `Checkbox`, `SegmentedControl`, `Card`, `ListItem`, `Banner`, `EmptyState`, `IconButton` |
| **Tests**              | Jest and React Native Testing Library for logic, sync, storage and components, plus database tests. GitHub Actions runs them all                                |
| **Docs**               | Setup, architecture, deployment and security guides                                                                                                             |

The example app is a small task list with a profile screen, so you can see both offline-first and
online-only data patterns side by side.

---

## Quick start (local, about 10 minutes)

### Prerequisites

- **Node.js 22.13 or later** (`nvm use` reads `.nvmrc`)
- **Docker Desktop** (or another Docker runtime) for the local Supabase stack
- An iOS Simulator, an Android emulator, or a phone with a [development build](https://docs.expo.dev/develop/development-builds/introduction/) or Expo Go for SDK 58

### 1. Install

```bash
git clone https://github.com/xZurly/expo-supabase-starter.git my-app
cd my-app
npm install
npx expo install --fix   # aligns every Expo package with the installed SDK
```

### 2. Start Supabase locally

```bash
npm run db:start
```

This uses the [Supabase CLI](https://supabase.com/docs/guides/local-development) through `npx`. It
starts Postgres, Auth and a local mail inbox, then applies `supabase/migrations`. It prints the API URL,
the publishable key and the URL of the mail viewer. Keep them handy.

### 3. Configure the app

```bash
cp .env.example .env.local
```

```dotenv
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable (or anon) key printed by db:start>
```

On a **physical device**, replace `127.0.0.1` with your computer's LAN IP address. On the **Android
emulator**, use `10.0.2.2`.

### 4. Run it

```bash
npm start          # then press i (iOS), a (Android) or w (web)
```

Sign in with any email address. The code arrives in the local mail viewer (the URL printed in step 2).

> If the app shows a **Connect Supabase** screen, the environment variables are missing. Check
> `.env.local` and restart with `npx expo start --clear`.

---

## Using a hosted Supabase project

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Link it and push the schema:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

3. **Set up email delivery.** Supabase's built-in email sender is for testing only. It delivers only
   to members of your Supabase team. On free-tier projects created after 3 June 2026, its templates
   can't be edited either. Configure **custom SMTP** (for example Resend, Postmark, SES or SendGrid)
   under **Authentication → Emails → SMTP Settings**.
4. **Send a code instead of a link.** Under **Authentication → Emails → Templates**, edit both the
   **Magic Link** and **Confirm signup** templates so they include `{{ .Token }}`. You can paste in
   `supabase/templates/otp-code.html`.
5. Check **Authentication → Providers → Email → Email OTP Length**. If it isn't 6, set
   `EXPO_PUBLIC_OTP_LENGTH` to match.
6. Put the project URL and **publishable** key (Project Settings → API Keys) in `.env.local`.

Full production steps, including EAS Build, store submission and over-the-air updates, are in
**[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

> **Never** put a secret key, the `service_role` key or your database password in the app. The app
> refuses to start with a secret key and shows you why.

---

## How it works

```text
┌──────────── Device ─────────────┐            ┌──────── Supabase ────────┐
│                                 │            │                          │
│  UI ─▶ TasksRepository          │            │  Auth (email OTP)        │
│          │ write first          │            │                          │
│          ▼                      │   push     │  Postgres                │
│  SQLite: user-<uuid>.db  ◀──▶ SyncEngine ◀──▶│   tasks + RLS policies   │
│  (one file per account)         │   pull     │   updated_at trigger     │
│                                 │            │                          │
│  Keychain / Keystore:           │            │                          │
│  session (chunked)              │            │                          │
└─────────────────────────────────┘            └──────────────────────────┘
```

- **Auth.** `signInWithOtp` sends a code and `verifyOtp` exchanges it for a session. Expo Router's
  protected routes swap the auth and app screens automatically when the session changes.
- **Sessions.** Supabase's session JSON is split into chunks and stored in `expo-secure-store`, so
  it never sits in plain-text storage. See `src/lib/secure-storage.ts`.
- **Local data.** The signed-in user's id picks the SQLite file. The data provider is keyed by user
  id, so an account switch tears down all state and open database handles.
- **Sync.** Changes are flagged as dirty locally. The sync engine pushes them, then pulls rows changed
  since its last cursor, using server-assigned timestamps. Local edits that haven't been pushed are
  never overwritten.

Read **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for the details and trade-offs.

---

## Project structure

```text
src/
  app/                    Expo Router routes
    (auth)/               sign-in.tsx, verify.tsx: shown when signed out
    (app)/                Tabs: index.tsx (tasks), settings.tsx: shown when signed in
    _layout.tsx           Providers + protected route guards
  components/             Reusable themed, accessible UI components
  data/                   Offline-first layer
    sqlite-store.ts       Per-account SQLite store + migrations
    memory-store.ts       In-memory store (tests and web)
    sync-engine.ts        Push/pull sync
    remote-tasks.ts       Supabase adapter
    tasks-repository.ts   The API the UI uses
  features/               Feature UI (tasks, profile, setup screen)
  lib/                    Supabase client, secure storage, validation, config
  providers/              Auth, data and theme providers
  theme/                  Design tokens
  test-utils/             Fakes and helpers for tests
supabase/
  migrations/             Schema + RLS policies
  tests/database/         pgTAP tests for the policies
  templates/              Email template with the OTP code
docs/                     Architecture, deployment and security guides
```

---

## Scripts

| Command                           | What it does                                                 |
| --------------------------------- | ------------------------------------------------------------ |
| `npm start`                       | Start the Expo dev server                                    |
| `npm run check`                   | Typecheck, lint and test in one go                           |
| `npm test` / `npm run test:ci`    | Jest tests (with coverage in CI mode)                        |
| `npm run typecheck`               | `tsc --noEmit`                                               |
| `npm run lint` / `npm run format` | ESLint (Expo config) / Prettier                              |
| `npm run db:start` / `db:stop`    | Start or stop local Supabase                                 |
| `npm run db:reset`                | Recreate the local database from migrations and seed         |
| `npm run db:test`                 | Run the pgTAP RLS tests                                      |
| `npm run db:types`                | Regenerate `src/lib/database.types.ts` from the local schema |
| `npm run doctor`                  | Run `expo-doctor` to check dependency health                 |

---

## Making it yours

1. **Rename the app.** In `app.json`, change `name`, `slug`, `scheme`, `ios.bundleIdentifier` and
   `android.package`. The `com.example.*` identifiers are placeholders.
2. **Replace the icons** in `assets/images/` (simple placeholder checkmarks are included).
3. **Change the look** in `src/theme/tokens.ts`. The contrast test in
   `src/theme/__tests__/tokens.test.ts` warns you if text stops being readable.
4. **Add your own synced table** by following the checklist in
   [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#adding-a-synced-table).
5. **Remove the example.** Delete `src/features/tasks` and `src/features/profile`, and adjust
   `src/app/(app)`.

---

## Testing

```bash
npm test          # unit, sync, storage and component tests
npm run db:test   # database RLS tests (needs `npm run db:start`)
```

What the tests cover:

- **Secure storage:** chunking, surrogate pairs (emoji), size limits, corrupted data
- **Local stores:** one shared contract test suite runs against both the in-memory store and the real
  SQL in `SQLiteStore` (using Node's built-in `node:sqlite`)
- **Sync:** push, pull, paging, deletions, offline queueing, edits made during a push, two-device
  convergence, single-flight behaviour
- **Account isolation:** at the store level and through the UI (switching accounts on one device)
- **Components:** behaviour and accessibility labels
- **Database:** RLS for read, insert, update, delete and upsert takeover, ownership transfer,
  column-level privileges and anonymous access

---

## Known limitations

These are deliberate trade-offs to keep the starter small. The docs explain how to go further.

- **Conflicts resolve as "last write to reach the server wins"** for a whole row. That suits most
  personal-data apps. Collaborative editing needs field-level merging or CRDTs.
- **Local SQLite isn't encrypted at rest.** Accounts are isolated from each other and the OS sandbox
  protects the app's files. For sensitive data, enable SQLCipher in `expo-sqlite`
  ([docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)).
- **On web**, data and sessions live in `localStorage`, since browsers have no secure enclave. The
  web build is meant for development and previews.
- **No realtime subscriptions.** Sync runs on launch, on reconnect, when the app returns to the
  foreground, after local edits and on pull-to-refresh. Supabase Realtime can trigger `syncNow()` if
  you need live updates.

---

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and follow the
[Code of Conduct](CODE_OF_CONDUCT.md). To report a security issue, see [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). Use it for anything, including commercial apps.

This project is independent and not affiliated with Expo or Supabase.
