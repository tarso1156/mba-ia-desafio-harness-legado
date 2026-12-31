// Identidade desta cópia do repositório: nome, portas, estado em disco e trava.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const RAIZ = fs.realpathSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'))
export const PASTA = path.join(RAIZ, '.balcao')
export const PASTA_LOGS = path.join(PASTA, 'logs')
export const PASTA_ANEXOS = path.join(PASTA, 'anexos')
const ARQUIVO_ESTADO = path.join(PASTA, 'estado.json')
const ARQUIVO_TRAVA = path.join(PASTA, 'trava')

// O nome sai do caminho, então duas cópias nunca dividem container, rede ou volume.
const hash = createHash('sha256').update(RAIZ).digest('hex')
const apelido = path.basename(RAIZ).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)
export const PROJETO = ['balcao', apelido, hash.slice(0, 8)].filter(Boolean).join('-')

// Uma vaga é um trio de portas. As faixas ficam abaixo das portas efêmeras do sistema
// e fora das que o navegador bloqueia (5060, 6000...).
const VAGAS = 800
const PASTA_RESERVAS = path.join(os.tmpdir(), `balcao-portas-${os.userInfo().username}`)
const VALIDADE_SEM_ESTADO_MS = 10 * 60 * 1000
const portasDaVaga = (vaga) => ({ api: 4200 + vaga, web: 5200 + vaga, db: 15400 + vaga })

export const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

function lerJson(arquivo) {
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  } catch {
    return null
  }
}

/** Estado gravado pela última subida; null se não existe ou se veio junto numa cópia da pasta. */
export function lerEstado() {
  const estado = lerJson(ARQUIVO_ESTADO)
  return estado?.raiz === RAIZ ? estado : null
}

/** Caminho antigo desta pasta, se ela foi movida depois da última subida. */
export function projetoDeixadoPraTras() {
  const estado = lerJson(ARQUIVO_ESTADO)
  return estado && estado.raiz !== RAIZ && !fs.existsSync(estado.raiz) ? estado.projeto : null
}

export function gravarEstado(estado) {
  fs.mkdirSync(PASTA, { recursive: true })
  const temporario = `${ARQUIVO_ESTADO}.${process.pid}`
  fs.writeFileSync(temporario, JSON.stringify({ ...estado, raiz: RAIZ, projeto: PROJETO }, null, 2) + '\n')
  fs.renameSync(temporario, ARQUIVO_ESTADO)
}

function vivo(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

/** Impede subida e derrubada simultâneas da mesma cópia. */
export async function travar() {
  fs.mkdirSync(PASTA, { recursive: true })
  for (let avisou = false; ; ) {
    try {
      fs.writeFileSync(ARQUIVO_TRAVA, String(process.pid), { flag: 'wx' })
      break
    } catch (err) {
      if (err.code !== 'EEXIST') throw err
    }
    let dono = NaN
    try {
      dono = Number(fs.readFileSync(ARQUIVO_TRAVA, 'utf8'))
    } catch {
      continue
    }
    if (dono && !vivo(dono)) {
      fs.rmSync(ARQUIVO_TRAVA, { force: true })
      continue
    }
    if (!avisou) console.log(`Outra subida ou derrubada desta cópia está em andamento (pid ${dono}). Esperando...`)
    avisou = true
    await esperar(500)
  }
  process.on('exit', () => fs.rmSync(ARQUIVO_TRAVA, { force: true }))
  for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sinal, () => process.exit(130))
}

function escuta(porta, host) {
  return new Promise((ok) => {
    const servidor = net.createServer()
    servidor.once('error', (err) => ok(err.code !== 'EADDRINUSE' && err.code !== 'EACCES'))
    servidor.listen({ port: porta, host, exclusive: true }, () => servidor.close(() => ok(true)))
  })
}

/** No macOS dá para escutar em 0.0.0.0 com 127.0.0.1 ocupado, por isso testa cada endereço. */
export async function portaLivre(porta) {
  for (const host of ['127.0.0.1', '::1', '0.0.0.0', '::']) {
    if (!(await escuta(porta, host))) return false
  }
  return true
}

/** A reserva evita que duas cópias subindo juntas escolham as mesmas portas antes de ocupá-las. */
function reservar(vaga) {
  fs.mkdirSync(PASTA_RESERVAS, { recursive: true })
  const arquivo = path.join(PASTA_RESERVAS, String(vaga))
  try {
    fs.writeFileSync(arquivo, RAIZ, { flag: 'wx' })
    return true
  } catch (err) {
    if (err.code !== 'EEXIST') throw err
  }
  const dono = fs.readFileSync(arquivo, 'utf8')
  if (dono === RAIZ) return true
  const recente = Date.now() - fs.statSync(arquivo).mtimeMs < VALIDADE_SEM_ESTADO_MS
  const estadoDoDono = lerJson(path.join(dono, '.balcao', 'estado.json'))
  const emUso = estadoDoDono ? estadoDoDono.raiz === dono && estadoDoDono.vaga === vaga : recente && fs.existsSync(dono)
  if (emUso) return false
  fs.rmSync(arquivo, { force: true })
  return reservar(vaga)
}

/** Mantém as portas da última subida; se alguma foi tomada, escolhe outro trio livre. */
export async function escolherPortas(estado, portaDoBancoNoAr) {
  const livres = async (portas) => {
    for (const porta of Object.values(portas)) {
      if (porta !== portaDoBancoNoAr && !(await portaLivre(porta))) return false
    }
    return true
  }
  const inicio = estado?.vaga ?? parseInt(hash.slice(0, 8), 16) % VAGAS
  for (let i = 0; i < VAGAS; i++) {
    const vaga = (inicio + i) % VAGAS
    const portas = portasDaVaga(vaga)
    if (reservar(vaga) && (await livres(portas))) return { vaga, portas }
  }
  throw new Error('Nenhum trio de portas livre.')
}
