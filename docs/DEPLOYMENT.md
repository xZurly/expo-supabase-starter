# Deployment

From a working local setup to the App Store, Google Play and the web.

- [1. Production Supabase project](#1-production-supabase-project)
- [2. Email delivery and templates](#2-email-delivery-and-templates)
- [3. App identity](#3-app-identity)
- [4. Environment variables on EAS](#4-environment-variables-on-eas)
- [5. Build and submit](#5-build-and-submit)
- [6. Over-the-air updates](#6-over-the-air-updates)
- [7. Web (optional)](#7-web-optional)
- [8. Shipping schema changes](#8-shipping-schema-changes)
- [Production checklist](#production-checklist)

---

## 1. Production Supabase project

```bash
npx supabase login
npx supabase link --project-ref <project-ref>   # Project Settings → General
npx supabase db push                            # applies supabase/migrations
```

Then, in the dashboard, open **Advisors → Security Advisor** and resolve anything it reports.

Tip: keep separate Supabase projects for staging and production, and map them to EAS environments
(step 4).

---

## 2. Email delivery and templates

Email OTP needs two things in production.

### Custom SMTP (required)

Supabase's built-in email sender is for trying things out. It only delivers to members of your
Supabase organisation, has a very low hourly limit and comes with no delivery guarantee. Free-tier
projects created after 3 June 2026 also **can't edit templates** while using it.

Set up a transactional email provider (Resend, Postmark, Amazon SES, SendGrid and others all work):

1. Verify a sending domain with the provider (SPF, DKIM and ideally DMARC).
2. In Supabase, open **Authentication → Emails → SMTP Settings**, enable custom SMTP and enter the
   provider's credentials.
3. Review **Authentication → Rate Limits**. Emails sent per hour should match your expected sign-ups.

### Templates that contain the code

By default Supabase emails a link. To send a code, edit **both** templates under
**Authentication → Emails → Templates** so they contain `{{ .Token }}`:

- **Magic Link:** sent to existing users
- **Confirm signup:** sent to new users while email confirmations are on

`supabase/templates/otp-code.html` is ready to paste in.

### OTP settings

Under **Authentication → Providers → Email**:

- **Email OTP Length:** must match `EXPO_PUBLIC_OTP_LENGTH` (6 by default; 6 to 10 supported).
- **Email OTP Expiration:** shorter is safer. 10 to 15 minutes is a good balance.

---

## 3. App identity

In `app.json`, replace the placeholders:

| Key                         | Example                     |
| --------------------------- | --------------------------- |
| `expo.name`                 | `Acme Tasks`                |
| `expo.slug`                 | `acme-tasks`                |
| `expo.scheme`               | `acmetasks`                 |
| `expo.ios.bundleIdentifier` | `com.yourcompany.acmetasks` |
| `expo.android.package`      | `com.yourcompany.acmetasks` |

Replace the icons in `assets/images/` (1024×1024 PNG for `icon.png`; `adaptive-icon.png` should
keep its artwork inside the central 66%).

Then connect the project to EAS:

```bash
npm install -g eas-cli
eas login
eas init        # adds your EAS projectId to app.json
eas update:configure   # optional, see step 6
```

---

## 4. Environment variables on EAS

`EXPO_PUBLIC_*` values are compiled into the JavaScript bundle. They're meant to be public; RLS keeps
data private. Store them per environment on EAS:

```bash
eas env:set --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --environment production --visibility plaintext
eas env:set --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <publishable-key> --environment production --visibility plaintext
# repeat with --environment preview / development for your staging project
```

`eas.json` maps each build profile to an environment (`development`, `preview`, `production`).
`eas env:pull --environment development` writes the values to `.env.local` for local work.

Alternatively, the EAS CLI Supabase integration (`eas integrations:supabase:connect`) can create or link
a project and write these variables for you.

---

## 5. Build and submit

```bash
# Internal testing builds (installable on registered devices / via link)
eas build --profile preview --platform all

# Store builds (build numbers auto-increment)
eas build --profile production --platform all

# Upload to App Store Connect / Google Play
eas submit --platform ios --latest
eas submit --platform android --latest
```

The first iOS build walks you through certificates and provisioning. The first Android submission
needs a Google Play service account key; EAS guides you through it.

**Store review notes:**

- Review teams need to sign in. Give them a working email address they can read, or a dedicated
  review account, in the review notes.
- Apple requires apps with account creation to also offer **account deletion**. Implement it with
  a Supabase Edge Function that calls `auth.admin.deleteUser()` with the service role key, which
  must stay on the server. The `on delete cascade` foreign keys remove the user's rows.
- Data safety / privacy labels: the starter collects an email address for authentication and the
  content users create. Update the labels to match what your app adds.

---

## 6. Over-the-air updates

JavaScript-only changes can ship without store review:

```bash
npx expo install expo-updates
eas update:configure
eas update --channel production --message "Fix typo on settings screen"
```

The build profiles in `eas.json` already declare channels. Native changes (new native modules,
`app.json` plugin changes, SDK upgrades) need a new build.

---

## 7. Web (optional)

```bash
npx expo export --platform web   # outputs dist/
eas deploy --prod                # EAS Hosting, or upload dist/ to any static host
```

On web, sessions and offline data live in `localStorage`. Treat the web build as a convenience, not a
security-equivalent of the native apps.

---

## 8. Shipping schema changes

1. `npx supabase migration new <name>` and write additive SQL. Add columns as nullable or with
   defaults; avoid renames and drops while old app versions are still in use.
2. Add pgTAP tests and run `npm run db:test`.
3. `npx supabase db push` to staging, test, then to production.
4. If the device schema changes, append to `MIGRATIONS` in `src/data/sqlite-store.ts`.
5. Release the app. Remember that older app versions keep running against the new schema.

---

## Production checklist

- [ ] Custom SMTP configured with a verified domain
- [ ] Magic Link **and** Confirm signup templates contain `{{ .Token }}`
- [ ] OTP length matches `EXPO_PUBLIC_OTP_LENGTH`; expiry reviewed
- [ ] Auth rate limits reviewed
- [ ] Migrations applied; Security Advisor clean; `npm run db:test` green
- [ ] RLS enabled with tests for every table you added
- [ ] Only the publishable key is in the app (never a secret / service role key)
- [ ] `app.json` identifiers, name, scheme and icons replaced
- [ ] EAS environment variables set for each environment
- [ ] Account deletion implemented (required by Apple)
- [ ] Privacy policy URL and store privacy labels completed
- [ ] Error monitoring added (for example Sentry) if you need crash reports
