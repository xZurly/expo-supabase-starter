# Security

## Reporting a vulnerability

Please **don't** open a public issue for security problems. Report them privately through
[GitHub Security Advisories](https://github.com/xZurly/expo-supabase-starter/security/advisories/new).

Include what you found, how to reproduce it and the impact you expect. You can expect an
acknowledgement within a few days. Fixes are released as soon as practical, and reporters are credited
unless they prefer otherwise.

Only the latest release on `main` is supported.

## Security model

This starter is a template, so the security of an app built from it depends on how it's configured
and extended. Here's what the starter does and what remains your responsibility.

### What the starter does

| Concern                  | Approach                                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Data access              | Row Level Security on every table, least-privilege grants, pgTAP tests for cross-user access                      |
| Client credentials       | Only the publishable key ships in the app. The app refuses to start if it detects a secret / `service_role` key   |
| Session storage (native) | iOS Keychain (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`) or Android Keystore-backed encryption, excluded from backups |
| Session storage (web)    | `localStorage` (standard for browser apps; no hardware-backed storage exists)                                     |
| Local data separation    | One database per account; stores reject rows for other accounts; option to wipe local data at sign-out            |
| Authentication           | Passwordless email codes via Supabase Auth; rate limits enforced by Supabase                                      |
| Server-controlled fields | `updated_at` set by trigger; `user_id` checked by policy; profile columns protected by column grants              |
| Functions                | `security definer` functions use an empty `search_path` and have `execute` revoked from client roles              |

### Your responsibility

- **Write RLS policies and tests for every table you add.** RLS is the security boundary, because the
  publishable key is public.
- **Never ship secrets.** Anything in the app bundle, including `EXPO_PUBLIC_*` variables, can be
  extracted. Keep privileged operations in Edge Functions or your own backend.
- **Configure Auth for production:** custom SMTP, sensible OTP expiry and rate limits (see
  [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).
- **Consider encrypting local data at rest** (SQLCipher via `expo-sqlite`) if your app stores
  sensitive information. By default the local database relies on the OS app sandbox.
- **Keep dependencies updated** (`npx expo install --fix`, `npm audit`).
