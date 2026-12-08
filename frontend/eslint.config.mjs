import nx from '@nx/eslint-plugin';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: ['**/dist', '**/out-tsc'],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          // @edu/ui/reunions is its own entry point, loaded when a Réunions page opens; the rest of @edu/ui stays eager.
          checkDynamicDependenciesExceptions: ['@edu/ui', '@edu/ui/reunions'],
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
          depConstraints: [
            {
              sourceTag: '*',
              onlyDependOnLibsWithTags: ['*'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.cts', '**/*.mts', '**/*.js', '**/*.jsx', '**/*.cjs', '**/*.mjs'],
    // Override or add rules here
    rules: {},
  },
  {
    // <edu-combobox> (the searchable drop-down list) holds an <input>: a <label> around it names it.
    files: ['**/*.html'],
    rules: {
      '@angular-eslint/template/label-has-associated-control': [
        'error',
        { controlComponents: ['edu-combobox', 'edu-rich-text'] },
      ],
    },
  },
  {
    // Frontend standard (FRONTEND-STANDARD.md): a feature never imports another feature.
    // Code used by several features goes in core/ or shared/.
    files: ['**/src/app/features/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^\\.\\./(?!\\.\\./)',
              message: 'A feature must not import another feature. Move the shared code to core/ or shared/.',
            },
          ],
        },
      ],
    },
  },
];
