import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'dev-dist/**/*',
      'playwright-report/**/*',
      'test-results/**/*',
      'node_modules/**/*',
      'apps/android/android/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
