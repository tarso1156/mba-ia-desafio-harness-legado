// Testes da G13, numa cópia mínima do projeto. Rodam junto com a G13, em `npm run gates`.
// Ao mudar a regra, acrescente aqui o texto que ela errava.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { conferirDocumentacao } from './documentacao.mjs'

for (const nome of Object.keys(process.env)) if (nome.startsWith('GIT_')) delete process.env[nome]

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-g13-'))
after(() => fs.rmSync(raiz, { recursive: true, force: true }))

const gravar = (arquivo, texto = '') => {
  fs.mkdirSync(path.dirname(path.join(raiz, arquivo)), { recursive: true })
  fs.writeFileSync(path.join(raiz, arquivo), texto)
}
const git = (...args) => execFileSync('git', ['-C', raiz, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const pacote = (...scripts) => JSON.stringify({ scripts: Object.fromEntries(scripts.map((s) => [s, 'x'])) })

const limpos = { 'AGENTS.md': 'Veja `docs/arquitetura.md`.\n', 'README.md': '# Projeto\n', 'docs/arquitetura.md': '# Arquitetura\n', 'docs/incidentes.md': '# Incidentes\n' }
for (const [arquivo, texto] of Object.entries(limpos)) gravar(arquivo, texto)
fs.symlinkSync('AGENTS.md', path.join(raiz, 'CLAUDE.md'))
gravar('.gitignore', 'node_modules\n')
gravar('package.json', pacote('up', 'down', 'gates'))
gravar('api/package.json', pacote('test', 'worker'))
gravar('web/package.json', pacote('dev'))
gravar('blackbox/package.json', pacote('test'))
for (const a of ['api/src/main.ts', 'api/src/services/stats-service.ts', 'api/src/services/ticket-service.test.ts', 'web/src/main.tsx', 'kit-gates/verificar.sh', 'scripts/gates/index.mjs']) gravar(a)
for (const a of ['node_modules/.bin/eslint', 'api/node_modules/.bin/prisma', 'web/node_modules/.bin/vite']) gravar(a)
git('init', '-q')
git('add', '-A')
git('-c', 'user.name=teste', '-c', 'user.email=teste@localhost', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'base')

const bloco = (texto, linguagem = 'bash') => `\`\`\`${linguagem}\n${texto}\n\`\`\``

/** Confere a cópia com `texto` em `arquivo` e depois devolve o arquivo ao que era. */
function conferir(texto, arquivo = 'docs/teste.md') {
  gravar(arquivo, `${texto}\n`)
  try {
    return conferirDocumentacao(raiz)
  } finally {
    if (limpos[arquivo]) gravar(arquivo, limpos[arquivo])
    else fs.rmSync(path.join(raiz, arquivo))
  }
}

const mentiras = [
  'Veja `api/src/controllers/`.',
  'Rotas em api/src/controllers/tickets.ts hoje.',
  '[x](naoexiste.md)',
  '[x](../docs/nada.md)',
  'Mude o `schema.prisma`.',
  '`.eslintrc.json`',
  '`API/src/main.ts`',
  '`api/src/**/*.spec.ts`',
  '`web/src/store/<nome>.ts`',
  '`.balcao/logs/front.log`',
  'Rode `npm run migrate`.',
  'Rode `npm test`.',
  '`cd api && npm run up`',
  '`cd web && npm t`',
  '`npm --prefix web test`',
  '`AI_MODE=fake npm run worker`',
  '`cd api && npx eslint src`',
  '`node scripts/subir.mjs`',
  '`bash kit-gates/rodar.sh .`',
  '`git add api/src/rotas/x.ts`',
  bloco('npm run dev'),
  bloco('cd api\nnpm run gates', 'sh'),
  bloco('cd backend && npm test'),
  bloco('make up'),
  bloco('bash kit-gates/verificar.sh . "npm run verificar"'),
]
for (const texto of mentiras) {
  test(`acusa: ${JSON.stringify(texto)}`, () => {
    const violacoes = conferir(texto)
    assert.ok(violacoes.length, 'a regra deixou passar')
    assert.deepEqual([...new Set(violacoes.map((v) => `${v.regra} ${v.arquivo}`))], ['G13 docs/teste.md'])
  })
}

const verdades = [
  '`POST /api/tickets` e `/api/stats`',
  '`process.env`, `import.meta.env`, `console.log`, `res.json` e `.test.ts`',
  '`application/json` e `multipart/form-data`',
  '`@prisma/client`, `openai`, `express`',
  '`http://localhost:<porta>/api/health`',
  '`admin@balcao.dev`',
  '`~/.npmrc`, `.git/config` e `api/.env`',
  '`api/src/services/<nome>-service.ts` e `api/src/**/*.test.ts`',
  'Mude api/src/main.ts, ou web/src/.',
  'cliente/atendente e/ou admin',
  '[a](arquitetura.md#erros), [b](https://exemplo.dev/y.md) e [c](#z)',
  '`npm ci`, `npm run down -- --apagar-dados` e `docker compose ps`',
  '`cd api && npx prisma studio`',
  '`node -p 1+1`',
  '`{ "error": "x/y" }`',
  bloco('cd api && npm test # unitários\ncd ../blackbox\nAPI_URL=http://localhost:<porta da API> npm test'),
  bloco('git worktree add ../copia-b\ncd ../copia-b\nnpm run up'),
  bloco('bash kit-gates/verificar.sh . "npm run gates" G13'),
  bloco('{ "a": "npm run nada" }', 'json'),
  bloco('qualquer/coisa que não é comando', ''),
]
for (const texto of verdades) {
  test(`aceita: ${JSON.stringify(texto)}`, () => assert.deepEqual(conferir(texto), []))
}

test('acusa AGENTS.md com mais de 60 linhas', () => {
  assert.deepEqual(conferir('x\n'.repeat(59) + 'x', 'AGENTS.md'), [])
  assert.equal(conferir('x\n'.repeat(60) + 'x', 'AGENTS.md')[0]?.arquivo, 'AGENTS.md')
})

test('acusa CLAUDE.md que não é link para o AGENTS.md', () => {
  const claude = path.join(raiz, 'CLAUDE.md')
  fs.rmSync(claude)
  try {
    assert.equal(conferirDocumentacao(raiz)[0]?.arquivo, 'CLAUDE.md')
    gravar('CLAUDE.md', 'Leia o AGENTS.md\n')
    assert.equal(conferirDocumentacao(raiz)[0]?.arquivo, 'CLAUDE.md')
  } finally {
    fs.rmSync(claude, { force: true })
    fs.symlinkSync('AGENTS.md', claude)
  }
})

test('acusa incidente com commit fora do histórico', () => {
  assert.deepEqual(conferir(`\`${git('rev-parse', '--short', 'HEAD')}\``, 'docs/incidentes.md'), [])
  assert.equal(conferir('`deadbee`', 'docs/incidentes.md')[0]?.arquivo, 'docs/incidentes.md')
})
