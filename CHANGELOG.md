# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-05

### Added

- Expo SDK 58 / React Native 0.88 app with TypeScript (strict) and Expo Router protected routes.
- Supabase email OTP sign-in and sign-up with resend cooldown and friendly error messages.
- Chunked secure session storage in the iOS Keychain or Android Keystore.
- Offline sessions: users stay signed in when a token can't be refreshed because the device is offline.
- Per-account SQLite databases, with sign-out options to keep or remove local data.
- Offline-first sync engine: dirty tracking, batched upserts, paged incremental pulls, soft deletes,
  single-flight runs and reconnect/foreground triggers.
- Example schema (`profiles`, `tasks`) with RLS policies, least-privilege grants and pgTAP tests.
- Light, dark and system themes with WCAG AA-checked tokens.
- Reusable accessible components.
- Jest + React Native Testing Library test suite, and a GitHub Actions workflow running app and database tests.
- README, architecture, deployment and security documentation.

[Unreleased]: https://github.com/xZurly/expo-supabase-starter/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/xZurly/expo-supabase-starter/releases/tag/v1.0.0
