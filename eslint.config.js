import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import eslintConfigPrettier from 'eslint-config-prettier'

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/workflow/**',
      '**/cache/**',
      '**/assets/**',
      'apps/site/**', // astro 站点：自有工具链，不进 repo 级 lint/prettier
      '.agents/**', // 宿主 skills 安装目录：easywork-skills 分发产物，不入库
      '.claude/**', // 同上
    ],
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
)
