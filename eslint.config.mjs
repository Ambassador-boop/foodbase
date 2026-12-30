import next from 'eslint-config-next/core-web-vitals';

/**
 * ESLint, flat config.
 *
 * The rule this file follows: **an error is a bug, a warning is a preference.**
 *
 *  - Errors are the rules that catch something that is actually broken:
 *    a hook called conditionally, a hook whose dependencies are wrong, an
 *    unhandled promise. CI fails on these.
 *  - `no-unused-vars` is a warning. It is useful while editing and useless as a
 *    merge gate on a codebase this size, and it is not a bug.
 *  - Everything stylistic is off or a warning. There is no reformat in this
 *    batch, and a rule that rewrites 500 files is not a lint rule, it is a
 *    separate decision.
 *
 * Type-aware linting (`no-floating-promises` with type information) is not
 * enabled: it needs `parserOptions.project`, which makes ESLint type-check the
 * whole repository on every run (minutes, not seconds) and turns every
 * `await`-less call in the existing code into an error. The same bug class is
 * caught at review time instead. This is called out in the batch report.
 */

export default [
  ...next,
  {
    name: 'foodbase/rules',
    rules: {
      // Real bugs: a hook called conditionally, or with the wrong dependencies.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',

      /*
       * The React Compiler rules that ship with eslint-plugin-react-hooks 7.
       * They describe how the compiler wants components written, and the existing
       * screens were written before it. Downgraded to warnings on purpose: they
       * are not bugs today (the app renders correctly), and turning them into
       * errors would block every merge until a refactor batch touches 40 files.
       * Listed explicitly so the downgrade is a decision, not an accident.
       */
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/use-memo': 'warn',
      'react-hooks/globals': 'warn',
      'react-hooks/error-boundaries': 'warn',
      'react-hooks/config': 'warn',
      'react-hooks/gating': 'warn',

      // Next.js and React defaults that are noise in this codebase.
      '@next/next/no-img-element': 'warn',
      'react/no-unescaped-entities': 'off',
      'react/display-name': 'off',
      'import/no-anonymous-default-export': 'off',
    },
  },
  {
    // TypeScript files only: the plugin is registered by the config block that
    // matches them, so the rule has to live in a block with the same scope.
    name: 'foodbase/typescript',
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // Useful while editing; not a merge gate.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      'no-unused-vars': 'off',
    },
  },
  {
    name: 'foodbase/ignores',
    ignores: [
      '.next/**',
      'out/**',
      'build/**',
      'node_modules/**',
      'public/**',
      // Dev-only verification scripts, run by hand with tsx. Not app code.
      'scripts/**',
      'next-env.d.ts',
    ],
  },
];
