# Contributing

Thanks for helping improve Expo Supabase Starter. This guide covers how to set up the project, what
a good change looks like and how reviews work.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Report bugs.** Open an issue with steps to reproduce. Never paste real keys, emails or user data.
- **Improve the docs.** If something confused you, it will confuse the next person too.
- **Fix issues.** Look for `good first issue` and `help wanted` labels.
- **Propose features.** Open an issue first for anything substantial, so we can agree on the approach
  before you spend time on it. The starter aims to stay small and readable, so not every good idea
  belongs in the core.

## Development setup

Requirements: Node.js 22.13+, Docker (for local Supabase), and an iOS Simulator, Android emulator
or a device.

```bash
git clone https://github.com/<you>/expo-supabase-starter.git
cd expo-supabase-starter
npm install
npm run db:start                 # local Supabase
cp .env.example .env.local       # paste the URL and publishable key it printed
npm start
```

## Before you open a pull request

```bash
npm run check      # typecheck + lint + tests
npm run format     # Prettier
npm run db:test    # if you touched supabase/
```

CI runs the same checks, plus the database tests against a fresh Postgres.

## Guidelines

### Code

- TypeScript strict mode, no `any` unless there is a comment explaining why.
- Keep business logic in plain modules (`src/lib`, `src/data`) with injected dependencies, so it can
  be tested without a device. Keep React components thin.
- Components must be accessible: roles, labels for icon-only controls, 44pt+ touch targets, and
  colours from `useTheme()`.
- Prefer small, focused files with comments that explain **why**, not what.

### Tests

- New behaviour needs tests. Bug fixes need a test that fails without the fix.
- Changes to a `LocalStore` implementation must keep `src/test-utils/local-store-contract.ts` passing.
- Every new table or policy needs pgTAP tests in `supabase/tests/database/`.

### Database

- Add new migrations; **never edit a migration that has been released**.
- Every table needs RLS enabled, explicit grants and policies scoped `to authenticated` (or tighter).
- Run the Supabase Security Advisor on your change if you can.

### Dependencies

- Install Expo-compatible versions with `npx expo install <package>`.
- Avoid new dependencies when a few lines of code will do. Explain new ones in the PR.

### Commits and pull requests

- Keep PRs focused: one logical change per PR.
- [Conventional Commits](https://www.conventionalcommits.org/) are encouraged
  (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Update `CHANGELOG.md` under **Unreleased** for user-facing changes.
- Fill in the pull request template, including how you tested.

## Original work only

This project must stay free for anyone to use under the MIT licence. Please only contribute code,
text and assets that **you wrote yourself** or that come from a source with a compatible open-source
licence (credit it in the PR). Do **not** contribute code from employers' or clients' private
projects, purchased UI kits or templates, or anything you don't have the right to license under MIT.

## Releasing (maintainers)

1. Move **Unreleased** entries in `CHANGELOG.md` to a new version heading.
2. Bump `version` in `package.json` and `app.json`.
3. Tag `vX.Y.Z` and create a GitHub release with the changelog notes.

## Questions

Open a [discussion or issue](https://github.com/xZurly/expo-supabase-starter/issues). For security
reports, see [SECURITY.md](SECURITY.md).
