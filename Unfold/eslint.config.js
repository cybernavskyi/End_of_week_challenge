// Style plus the module boundaries of architecture 4: core is pure, and view and print do not
// import each other or the app.
import tseslint from 'typescript-eslint';

const nodeGlobals = { process: 'readonly', console: 'readonly', URL: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly', fetch: 'readonly', Buffer: 'readonly' };

export default tseslint.config(
  { ignores: ['node_modules/**', 'dist/**', '.tmp/**', 'shots/**', 'test-results/**'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-restricted-syntax': ['error', { selector: 'TSEnumDeclaration', message: 'Use an `as const` object, not enum.' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    // The core runs in Node tests: no DOM, no clocks, no unseeded randomness, no imports from the
    // other folders.
    files: ['src/core/**/*.ts', 'src/contracts.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'localStorage'],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Pass a generator in.' },
        { object: 'Date', property: 'now', message: 'The core has no clocks.' },
        { object: 'performance', property: 'now', message: 'The core has no clocks.' },
      ],
      'no-restricted-imports': ['error', { patterns: [
        { regex: '(^|/)(view|print|app)(/|$)', message: 'src/core imports nothing from the other folders.' },
        { regex: '^three', message: 'src/core does not use three.js.' },
      ] }],
    },
  },
  {
    files: ['src/view/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ regex: '(^|/)(print|app)(/|$)', message: 'view does not import print or app.' }] }] },
  },
  {
    files: ['src/print/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [
      { regex: '(^|/)(view|app)(/|$)', message: 'print does not import view or app.' },
      { regex: '^three', message: 'src/print does not use three.js.' },
    ] }] },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: nodeGlobals },
  },
);
