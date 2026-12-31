// Roda todos os gates, sem parar na primeira falha, e termina com uma linha por violação:
//   <regra> <arquivo> (<detalhe>)
// `npm run gates -- G1 G2` roda só as regras citadas.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { conferirDocumentacao } from './documentacao.mjs'

const RAIZ = fs.realpathSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'))
const PACOTES = ['api', 'web']

const relativo = (arquivo, base = RAIZ) => path.relative(RAIZ, path.resolve(base, arquivo)).split(path.sep).join('/')

function executarNode(args, { cwd = RAIZ, env = process.env } = {}) {
  return new Promise((ok) => {
    const filho = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let saida = ''
    let erro = ''
    filho.stdout.setEncoding('utf8').on('data', (t) => (saida += t))
    filho.stderr.setEncoding('utf8').on('data', (t) => (erro += t))
    filho.on('close', (codigo) => ok({ codigo, saida, erro }))
  })
}

const rodar = (pacoteDoBin, bin, args, opcoes) => executarNode([path.join(RAIZ, pacoteDoBin, 'node_modules', '.bin', bin), ...args], opcoes)

/** Ferramenta que quebra é falha da regra. Sem isto, um erro de configuração viraria "passou". */
function lerJson(texto, r) {
  try {
    return JSON.parse(texto)
  } catch {
    throw new Error(`não devolveu um relatório (código ${r.codigo})\n${(r.erro || r.saida).trim().slice(0, 2000)}`)
  }
}

async function tipos(projeto) {
  const pacote = projeto.split('/')[0]
  // O cache guarda também os erros: o tsc confere o conteúdo dos arquivos e repete os que continuam.
  const cache = path.join(RAIZ, pacote, 'node_modules', '.cache', 'gates', `${path.basename(projeto)}.tsbuildinfo`)
  const args = ['--noEmit', '--pretty', 'false', '--incremental', '--tsBuildInfoFile', cache, '-p', path.join(RAIZ, projeto)]
  const r = await rodar(pacote, 'tsc', args)
  const violacoes = []
  for (const linha of r.saida.split('\n')) {
    const m = linha.match(/^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/)
    if (m) violacoes.push({ regra: 'G1', arquivo: relativo(m[1]), linha: Number(m[2]), detalhe: `${m[3]} ${m[4]}` })
  }
  if (r.codigo !== 0 && !violacoes.length) throw new Error(`tsc falhou (código ${r.codigo})\n${(r.saida + r.erro).trim()}`)
  return violacoes
}

const REGRA_DO_ESLINT = { 'balcao/env-so-na-config': 'G5', 'balcao/front-nao-le-api': 'G8', 'balcao/sem-endereco-fixo': 'G12' }

async function lint() {
  const r = await rodar('.', 'eslint', ['--format', 'json', ...PACOTES])
  const arquivos = lerJson(r.saida, r)
  if (!arquivos.length) throw new Error('eslint não analisou nenhum arquivo')
  return arquivos.flatMap((a) =>
    a.messages.map((m) => ({
      regra: REGRA_DO_ESLINT[m.ruleId] ?? 'G2',
      arquivo: relativo(a.filePath),
      linha: m.line,
      detalhe: `${m.ruleId ?? 'eslint'}: ${m.message}`,
    })),
  )
}

function arquivosDeTeste(pasta) {
  return fs.readdirSync(pasta, { recursive: true, encoding: 'utf8' }).filter((a) => a.endsWith('.test.ts')).map((a) => path.join(pasta, a))
}

async function testes() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-'))
  const relatorio = path.join(pasta, 'testes.json')
  // Teste unitário não depende do ambiente: o que ele precisar da configuração, recebe por parâmetro.
  const env = { ...process.env }
  for (const nome of ['DATABASE_URL', 'NODE_ENV', 'AI_MODE']) delete env[nome]
  try {
    const r = await rodar('api', 'vitest', ['run', '--reporter=json', `--outputFile=${relatorio}`], { cwd: path.join(RAIZ, 'api'), env })
    const dados = lerJson(fs.existsSync(relatorio) ? fs.readFileSync(relatorio, 'utf8') : '', r)
    const violacoes = []
    const vistos = new Set()
    for (const arquivo of dados.testResults) {
      const nome = relativo(arquivo.name)
      vistos.add(nome)
      const ruins = arquivo.assertionResults.filter((t) => t.status !== 'passed')
      for (const t of ruins) {
        const motivo = t.status === 'failed' ? (t.failureMessages?.[0] ?? 'falhou') : `teste não rodou (${t.status})`
        violacoes.push({ regra: 'G3', arquivo: nome, detalhe: `${t.fullName}: ${motivo.split('\n')[0]}` })
      }
      if (arquivo.status !== 'passed' && !ruins.length) {
        violacoes.push({ regra: 'G3', arquivo: nome, detalhe: (arquivo.message || 'o arquivo não carregou').split('\n')[0] })
      }
    }
    for (const arquivo of arquivosDeTeste(path.join(RAIZ, 'api', 'src')).map((a) => relativo(a))) {
      if (!vistos.has(arquivo)) violacoes.push({ regra: 'G3', arquivo, detalhe: 'o vitest não rodou este arquivo' })
    }
    if (r.codigo !== 0 && !violacoes.length) throw new Error(`vitest falhou (código ${r.codigo})\n${r.erro.trim().slice(0, 2000)}`)
    return violacoes
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true })
  }
}

async function dependencias() {
  const fora = /^(node_modules|dist|package(-lock)?\.json|\..*)$/
  const alvos = PACOTES.flatMap((p) => fs.readdirSync(path.join(RAIZ, p)).filter((n) => !fora.test(n)).map((n) => `${p}/${n}`))
  const r = await rodar('.', 'depcruise', ['--config', '.dependency-cruiser.mjs', '--output-type', 'json', ...alvos])
  const { summary } = lerJson(r.saida, r)
  if (!summary.totalCruised) throw new Error('dependency-cruiser não analisou nenhum arquivo')
  return summary.violations.flatMap((v) => {
    if (!v.cycle) return [{ regra: v.rule.name, arquivo: v.from, detalhe: `importa ${v.to}` }]
    // O relatório cita um arquivo por ciclo; a lista cita todos, já que qualquer um pode ser o culpado.
    const ciclo = v.cycle.map((c) => c.name)
    return [...new Set([v.from, ...ciclo])].map((arquivo) => ({ regra: v.rule.name, arquivo, detalhe: `ciclo: ${[v.from, ...ciclo].join(' > ')}` }))
  })
}

const TIPO_DO_KNIP = {
  files: 'arquivo sem uso', dependencies: 'dependência sem uso', devDependencies: 'dependência sem uso',
  optionalPeerDependencies: 'dependência opcional não declarada', unlisted: 'dependência não declarada', binaries: 'binário não declarado',
  unresolved: 'import não resolvido', exports: 'export sem uso', nsExports: 'export sem uso', types: 'export de tipo sem uso',
  nsTypes: 'export de tipo sem uso', enumMembers: 'membro de enum sem uso', namespaceMembers: 'membro de namespace sem uso',
  duplicates: 'export duplicado', catalog: 'catálogo sem uso', cycles: 'ciclo',
}

async function semUso(pacote) {
  const base = path.join(RAIZ, pacote)
  const r = await rodar('.', 'knip', ['--directory', base, '--reporter', 'json', '--no-progress'])
  const { issues } = lerJson(r.saida, r)
  const violacoes = issues.flatMap((item) =>
    Object.entries(item).flatMap(([tipo, lista]) =>
      !Array.isArray(lista) || tipo === 'owners'
        ? []
        : lista.map((i) => {
            const nome = Array.isArray(i) ? i.map((x) => x.name).join(', ') : i.name
            const detalhe = tipo === 'files' ? TIPO_DO_KNIP.files : `${TIPO_DO_KNIP[tipo] ?? tipo}: ${nome}`
            return { regra: 'G10', arquivo: relativo(item.file, base), linha: i.line, detalhe }
          }),
    ),
  )
  if (r.codigo !== 0 && !violacoes.length) throw new Error(`knip falhou (código ${r.codigo})\n${(r.erro || r.saida).trim().slice(0, 2000)}`)
  return violacoes
}

/** Uma lacuna na G13 não aparece na saída dela: os testes da própria regra rodam junto. */
async function documentacao() {
  const arquivo = 'scripts/gates/documentacao.test.mjs'
  const r = await executarNode(['--test-reporter=tap', path.join(RAIZ, arquivo)])
  const falhas = [...r.saida.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => ({ regra: 'G13', arquivo, detalhe: `teste da regra falhou: ${m[1]}` }))
  if (!falhas.length && (r.codigo !== 0 || !/^ok \d+ /m.test(r.saida))) throw new Error(`os testes da regra não rodaram (código ${r.codigo})\n${(r.erro || r.saida).trim().slice(0, 2000)}`)
  return [...conferirDocumentacao(RAIZ), ...falhas]
}

// `config` é o arquivo citado quando a própria ferramenta quebra.
const GATES = [
  ...['api/tsconfig.json', 'api/tsconfig.node.json', 'web/tsconfig.json', 'web/tsconfig.node.json'].map((p) => ({ nome: `tipos (${p})`, regras: ['G1'], config: p, rodar: () => tipos(p) })),
  { nome: 'lint', regras: ['G2', 'G5', 'G8', 'G12'], config: 'eslint.config.mjs', rodar: lint },
  { nome: 'testes unitários', regras: ['G3'], config: 'api/vitest.config.mts', rodar: testes },
  { nome: 'dependências', regras: ['G4', 'G6', 'G7', 'G8', 'G9', 'G11'], config: '.dependency-cruiser.mjs', rodar: dependencias },
  ...PACOTES.map((p) => ({ nome: `código sem uso (${p})`, regras: ['G10'], config: `${p}/knip.json`, rodar: () => semUso(p) })),
  { nome: 'documentação', regras: ['G13'], config: 'scripts/gates/documentacao.mjs', rodar: documentacao },
]

async function executar(gate) {
  const inicio = Date.now()
  let violacoes
  try {
    violacoes = await gate.rodar()
  } catch (err) {
    violacoes = gate.regras.map((regra) => ({ regra, arquivo: gate.config, detalhe: `o gate "${gate.nome}" não rodou: ${err.message}` }))
  }
  return { gate, violacoes, segundos: ((Date.now() - inicio) / 1000).toFixed(1) }
}

const faltando = ['.', ...PACOTES].filter((p) => !fs.existsSync(path.join(RAIZ, p, 'node_modules')))
if (faltando.length) {
  console.error('Dependências não instaladas nesta cópia. Rode `npm run up` na raiz do projeto.')
  process.exit(1)
}

const todas = [...new Set(GATES.flatMap((g) => g.regras))].sort((a, b) => a.slice(1) - b.slice(1))
const pedidas = process.argv.slice(2)
const invalida = pedidas.find((r) => !todas.includes(r))
if (invalida) {
  console.error(`Regra desconhecida: ${invalida}. As regras são ${todas.join(', ')}.`)
  process.exit(2)
}
const regras = pedidas.length ? todas.filter((r) => pedidas.includes(r)) : todas

const resultados = await Promise.all(GATES.filter((g) => g.regras.some((r) => regras.includes(r))).map(executar))
const linhas = new Set()
for (const { gate, violacoes, segundos } of resultados) {
  const minhas = violacoes.filter((v) => regras.includes(v.regra))
  console.log(`${minhas.length ? 'FALHOU' : 'ok    '}  ${gate.nome} [${gate.regras.filter((r) => regras.includes(r)).join(' ')}] ${segundos}s`)
  for (const v of minhas) {
    const local = v.linha ? `linha ${v.linha}, ` : ''
    linhas.add(`${v.regra} ${v.arquivo} (${local}${v.detalhe.replace(/\s+/g, ' ').slice(0, 400)})`)
  }
}

if (!linhas.size) {
  console.log(`\nGates: tudo certo (${regras.join(', ')}).`)
  process.exit(0)
}
console.log(`\nViolações (${linhas.size}):`)
console.log([...linhas].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).join('\n'))
process.exitCode = 1
