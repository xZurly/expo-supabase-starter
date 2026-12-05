// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

const jestGlobals = Object.fromEntries(
  [
    'jest',
    'describe',
    'it',
    'test',
    'expect',
    'beforeAll',
    'afterAll',
    'beforeEach',
    'afterEach',
  ].map((name) => [name, 'readonly']),
);

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    files: ['**/__tests__/**', 'src/test-utils/**', 'jest.setup.ts'],
    languageOptions: { globals: jestGlobals },
  },
  {
    ignores: ['dist/*', 'coverage/*', '.expo/*', 'supabase/*', 'src/lib/database.types.ts'],
  },
]);
