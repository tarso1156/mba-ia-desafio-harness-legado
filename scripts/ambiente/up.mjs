// Sobe esta cópia do Balcão: banco, migrations, seed, API, worker e front.
// Pode rodar de novo sem derrubar: o banco fica no ar e os processos reiniciam com o código atual.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  escolherPortas, esperar, gravarEstado, lerEstado, PASTA_ANEXOS, PASTA_LOGS, projetoDeixadoPraTras, PROJETO, RAIZ, travar,
} from './copia.mjs'
import { gerarEnv } from './env.mjs'
import { appRodando, compose, encerrar, fimDoLog, grupoVivo, iniciar, portaDoBancoNoAr, rodar } from './processos.mjs'

const API = path.join(RAIZ, 'api')
const WEB = path.join(RAIZ, 'web')
const LIMITE_MS = 60_000
const QUEDA_MS = 3_000

function conferirMaquina() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error(`Node.js 22 ou superior é obrigatório (aqui: ${process.version}).`)
  if (spawnSync('docker', ['compose', 'version']).status !== 0) throw new Error('Docker com "docker compose" é obrigatório.')
  if (spawnSync('docker', ['info']).status !== 0) throw new Error('O Docker não responde. Ele está rodando?')
}

/**
 * As worktrees dividem o mesmo .git/config: ativar numa vale para todas (o caminho relativo acha o
 * hook de cada uma), e duas subidas simultâneas disputam a trava do arquivo, daí as tentativas.
 */
async function ativarHook() {
  const git = (...args) => spawnSync('git', ['-C', RAIZ, ...args], { encoding: 'utf8' })
  const topo = git('rev-parse', '--show-toplevel')
  if (topo.status !== 0 || fs.realpathSync(topo.stdout.trim()) !== RAIZ) return
  let erro = ''
  for (let i = 0; i < 20; i++) {
    if (git('config', '--get', 'core.hooksPath').stdout.trim() === '.githooks') return
    erro = git('config', 'core.hooksPath', '.githooks').stderr.trim()
    if (erro) await esperar(100)
  }
  throw new Error(`não consegui ativar o hook do Git: ${erro}`)
}

/** Reinstala só quando o lockfile, o package.json ou o Node mudam. */
async function instalar(pasta) {
  const nome = pasta === RAIZ ? 'raiz' : path.basename(pasta)
  const carimbo = path.join(pasta, 'node_modules', '.balcao-instalado')
  const hash = createHash('sha256').update(process.version + process.arch)
  for (const arquivo of ['package.json', 'package-lock.json']) hash.update(fs.readFileSync(path.join(pasta, arquivo)))
  const atual = hash.digest('hex')
  if (fs.existsSync(carimbo) && fs.readFileSync(carimbo, 'utf8') === atual) return
  console.log(`Instalando dependências (${nome})...`)
  await rodar(`instalar-${nome}`, 'npm', ['ci', '--include=dev', '--legacy-peer-deps=false', '--no-audit', '--no-fund'], { cwd: pasta })
  fs.writeFileSync(carimbo, atual)
}

async function esperarPronto(titulo, nome, processo, pronto) {
  const inicio = Date.now()
  let vistoEm = 0
  while (Date.now() - inicio < LIMITE_MS) {
    if (await pronto()) return
    if (!grupoVivo(processo.grupo)) break
    if (nome !== 'web') {
      if (appRodando(nome, processo.grupo)) vistoEm = Date.now()
      else if (vistoEm && Date.now() - vistoEm > QUEDA_MS) break
    }
    await esperar(250)
  }
  throw new Error(`${titulo} não ficou no ar. Log: ${processo.log}\n\n${fimDoLog(processo.log)}`)
}

async function responde(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok
  } catch {
    return false
  }
}

async function subir() {
  conferirMaquina()
  await travar()
  fs.mkdirSync(PASTA_LOGS, { recursive: true })
  fs.mkdirSync(PASTA_ANEXOS, { recursive: true })

  const antigo = projetoDeixadoPraTras()
  if (antigo) console.log(`Esta pasta foi movida. O banco antigo ficou no projeto ${antigo}; apague com: docker compose -p ${antigo} down -v`)

  await ativarHook()
  const anterior = lerEstado()
  await encerrar(anterior?.processos)
  const { vaga, portas } = await escolherPortas(anterior, portaDoBancoNoAr())
  const estado = { vaga, portas, processos: {} }
  gravarEstado(estado)
  const env = gerarEnv(portas)
  const envApi = { ...env.api, NODE_ENV: 'development', PRISMA_HIDE_UPDATE_MESSAGE: '1' }

  // allSettled: numa falha, nada continua mexendo na pasta depois que o comando sai.
  const passos = await Promise.allSettled([
    instalar(API).then(() => rodar('prisma-generate', process.execPath, ['node_modules/.bin/prisma', 'generate'], { cwd: API, env: envApi })),
    instalar(WEB),
    instalar(RAIZ),
    (console.log('Subindo o banco...'), compose('banco', ['up', '-d', '--wait'], portas.db)),
  ])
  const falha = passos.find((p) => p.status === 'rejected')
  if (falha) throw falha.reason

  console.log('Aplicando migrations e seed...')
  await rodar('migrations', process.execPath, ['node_modules/.bin/prisma', 'migrate', 'deploy'], { cwd: API, env: envApi })
  await rodar('seed', process.execPath, ['node_modules/.bin/tsx', 'prisma/seed.ts'], { cwd: API, env: envApi })

  console.log('Subindo API, worker e front...')
  const abrir = (nome, envDoApp) => {
    estado.processos[nome] = iniciar(nome, envDoApp)
    gravarEstado(estado)
    return estado.processos[nome]
  }
  try {
    const api = abrir('api', envApi)
    const worker = abrir('worker', envApi)
    const web = abrir('web', { ...env.web, NODE_ENV: 'development' })
    await Promise.all([
      esperarPronto('A API', 'api', api, () => responde(`http://localhost:${portas.api}/api/health`)),
      esperarPronto('O worker', 'worker', worker, () => fimDoLog(worker.log).includes('worker de triagem rodando')),
      esperarPronto('O front', 'web', web, () => responde(`http://localhost:${portas.web}/`)),
    ])
  } catch (err) {
    await encerrar(estado.processos)
    throw err
  }

  console.log(`
Balcão no ar (${RAIZ})
  Front:   http://localhost:${portas.web}
  API:     http://localhost:${portas.api}
  Banco:   ${env.api.DATABASE_URL}
  Anexos:  ${PASTA_ANEXOS}
  Worker:  rodando, IA em modo ${env.api.AI_MODE}
  Logs:    ${PASTA_LOGS}
  Docker:  projeto ${PROJETO}

Para derrubar esta cópia: npm run down`)
}

subir().then(
  () => process.exit(0),
  (err) => {
    console.error(`\nA subida falhou: ${err.message}`)
    process.exit(1)
  },
)
