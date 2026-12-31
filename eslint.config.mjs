import tseslint from 'typescript-eslint'
import balcao from './scripts/gates/regras-eslint.mjs'

const EXTENSOES = '{ts,tsx,mts,cts,js,jsx,mjs,cjs}'

export default tseslint.config(
  // Só o resultado de build, na raiz de cada pacote. Nada de src/ fica de fora.
  { ignores: ['api/dist/', 'web/dist/'] },
  {
    files: [`{api,web}/**/*.${EXTENSOES}`],
    extends: [tseslint.configs.recommended],
    plugins: { balcao },
    // Comentário eslint-disable não tem efeito, e a regra sem-supressao ainda o acusa.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // O Express reconhece o tratador de erro pelos quatro parâmetros: `_` libera só parâmetro.
      '@typescript-eslint/no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'all' }],
      'balcao/sem-supressao': 'error',
    },
  },
  {
    files: [`api/src/**/*.${EXTENSOES}`],
    ignores: ['api/src/config/**'],
    rules: { 'balcao/env-so-na-config': ['error', 'process'] },
  },
  {
    files: [`web/src/**/*.${EXTENSOES}`],
    ignores: ['web/src/config/**'],
    rules: { 'balcao/env-so-na-config': ['error', 'import.meta'] },
  },
  { files: [`web/**/*.${EXTENSOES}`], rules: { 'balcao/front-nao-le-api': 'error' } },
  { files: [`{api,web}/src/**/*.${EXTENSOES}`], rules: { 'balcao/sem-endereco-fixo': 'error' } },
)
