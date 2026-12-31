// Comandos e processos em segundo plano da cópia.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { esperar, PASTA_LOGS, PROJETO, RAIZ } from './copia.mjs'

export function fimDoLog(arquivo, linhas = 25) {
  try {
    return fs.readFileSync(arquivo, 'utf8').trimEnd().split('\n').slice(-linhas).join('\n')
  } catch {
    return ''
  }
}

/** Roda um comando até o fim, com a saída em .balcao/logs/<nome>.log. */
export function rodar(nome, comando, args, { cwd = RAIZ, env = {} } = {}) {
  const log = path.join(PASTA_LOGS, `${nome}.log`)
  const saida = fs.openSync(log, 'w')
  return new Promise((ok, falha) => {
    const filho = spawn(comando, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', saida, saida] })
    fs.closeSync(saida)
    filho.once('error', (err) => falha(new Error(`${nome}: não consegui rodar "${comando}" (${err.message})`)))
    filho.once('close', (codigo) => {
      if (codigo === 0) ok()
      else falha(new Error(`${nome} falhou (código ${codigo}). Log: ${log}\n\n${fimDoLog(log)}`))
    })
  })
}

export function compose(nome, args, portaDoBanco = 0) {
  return rodar(nome, 'docker', ['compose', '-p', PROJETO, ...args], { env: { BALCAO_DB_PORT: String(portaDoBanco) } })
}

/** Porta publicada pelo Postgres desta cópia, ou null se ele está fora do ar. */
export function portaDoBancoNoAr() {
  const r = spawnSync('docker', ['compose', '-p', PROJETO, 'port', 'db', '5432'], {
    cwd: RAIZ,
    env: { ...process.env, BALCAO_DB_PORT: '0' },
    encoding: 'utf8',
  })
  const porta = r.status === 0 ? Number(r.stdout.trim().split(':').pop()) : 0
  return porta || null
}

const TSX = [path.join(RAIZ, 'api', 'node_modules', '.bin', 'tsx'), 'watch', '--clear-screen=false']
const APPS = {
  api: { pasta: 'api', args: [...TSX, 'src/main.ts'] },
  worker: { pasta: 'api', args: [...TSX, 'src/jobs/triage-worker.ts'] },
  web: { pasta: 'web', args: [path.join(RAIZ, 'web', 'node_modules', '.bin', 'vite'), '--clearScreen', 'false'] },
}

/** Inicia um app como líder do próprio grupo; ele continua depois que a subida termina. */
export function iniciar(nome, env) {
  const { pasta, args } = APPS[nome]
  const log = path.join(PASTA_LOGS, `${nome}.log`)
  const saida = fs.openSync(log, 'w')
  const filho = spawn(process.execPath, args, {
    cwd: path.join(RAIZ, pasta),
    env: { ...process.env, ...env },
    detached: true,
    stdio: ['ignore', saida, saida],
  })
  fs.closeSync(saida)
  filho.unref()
  if (!filho.pid) throw new Error(`Não consegui iniciar ${nome}.`)
  return { grupo: filho.pid, log }
}

function listarProcessos() {
  const r = spawnSync('ps', ['-A', '-ww', '-o', 'pid=,pgid=,stat=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`ps falhou: ${r.stderr || r.error?.message}`)
  return r.stdout.split('\n').flatMap((linha) => {
    const m = linha.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*?)\s*$/)
    return m && !m[3].startsWith('Z') ? [{ pid: Number(m[1]), grupo: Number(m[2]), comando: m[4] }] : []
  })
}

/**
 * O sistema reaproveita números de processo. Só é nosso o grupo em que algum processo
 * roda a partir do node_modules desta cópia.
 */
export function grupoVivo(grupo, processos = listarProcessos()) {
  const nossos = ['api', 'web'].map((parte) => path.join(RAIZ, parte, 'node_modules') + path.sep)
  return processos.some((p) => p.grupo === grupo && nossos.some((pasta) => p.comando.includes(pasta)))
}

/** O tsx watch continua vivo quando o código dele quebra; quem diz se o app roda é o filho. */
export function appRodando(nome, grupo) {
  const entrada = APPS[nome].args.at(-1)
  return listarProcessos().some((p) => p.grupo === grupo && p.pid !== grupo && p.comando.includes(entrada))
}

function sinalizar(grupo, sinal) {
  try {
    process.kill(-grupo, sinal)
  } catch (err) {
    if (err.code !== 'ESRCH') throw err
  }
}

/**
 * Encerra os apps desta cópia; devolve os nomes dos que estavam no ar. Além dos grupos
 * registrados, procura pela linha de comando: o registro some num `git clean -fdx`.
 */
export async function encerrar(registrados = {}) {
  const processos = listarProcessos()
  const alvos = new Map()
  for (const [nome, { args }] of Object.entries(APPS)) {
    const registrado = registrados[nome]?.grupo
    if (registrado && grupoVivo(registrado, processos)) alvos.set(registrado, nome)
    for (const p of processos) {
      if (p.pid === p.grupo && p.comando.endsWith(` ${args.join(' ')}`)) alvos.set(p.grupo, nome)
    }
  }
  let restantes = [...alvos.keys()]
  for (const grupo of restantes) sinalizar(grupo, 'SIGTERM')
  for (let i = 0; i < 25 && restantes.length; i++) {
    await esperar(200)
    const agora = listarProcessos()
    restantes = restantes.filter((grupo) => grupoVivo(grupo, agora))
  }
  for (const grupo of restantes) sinalizar(grupo, 'SIGKILL')
  return [...new Set(alvos.values())]
}
