// G13: o que a documentação cita precisa existir. Vale para AGENTS.md, README.md e docs/.
//   - caminhos: em `código`, em links e soltos no texto (api/src/...), sempre a partir da raiz;
//     <algo> e * valem como curinga e precisam casar com pelo menos um arquivo;
//   - comandos: em `código` e em blocos ```bash, que começam na raiz e obedecem ao `cd`;
//   - commits citados no registro de incidentes: precisam estar no histórico;
//   - AGENTS.md com no máximo 60 linhas, e CLAUDE.md como link simbólico para ele.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const MAXIMO_DE_LINHAS = 60
const INCIDENTES = 'docs/incidentes.md'

// Criados pela subida e ignorados pelo Git: podem faltar sem que a documentação esteja errada.
const GERADOS = [/^\.balcao(\/(estado\.json|anexos|logs(\/(api|worker|web)\.log)?))?$/, /^api\/\.env$/, /^web\/\.env\.local$/, /^((api|web|blackbox)\/)?node_modules$/, /^\.git(\/|$)/]

const EXTENSAO = /\.(md|[cm]?[jt]sx?|json|ya?ml|prisma|sql|css|html|sh|toml|env|log|txt)$/
const MIME = /^(application|audio|font|image|multipart|text|video)\//
// Têm cara de arquivo, mas são código (`process.env`, `res.json`) ou sufixo (`.test.ts`).
const NAO_E_ARQUIVO = /^((console|process|import\.meta|req|res)\.|\.(test|spec|d)\.)/
const LIVRES = new Set(['git', 'docker', 'curl'])

const git = (raiz, ...args) => spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

function listarArquivos(raiz) {
  const r = git(raiz, 'ls-files', '-co', '--exclude-standard', '-z')
  if (r.status !== 0) throw new Error(`git ls-files falhou: ${r.stderr.trim()}`)
  return r.stdout.split('\0').filter((a) => a && fs.existsSync(path.join(raiz, a)))
}

function comoRegex(caminho) {
  const partes = caminho.replace(/<[^>]*>/g, '*').split(/(\*\*\/|\*)/)
  const corpo = partes.map((p) => (p === '**/' ? '(.*/)?' : p === '*' ? '[^/]*' : p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
  return new RegExp(`^${corpo.join('')}$`)
}

function pareceCaminho(texto) {
  if (/[\s:=$()'",|]/.test(texto.replace(/<[^>]*>/g, '')) || /^[/~-]/.test(texto) || MIME.test(texto) || NAO_E_ARQUIVO.test(texto)) return false
  if (texto.startsWith('@')) return /^@[\w.-]+\.md$/.test(texto)
  return texto.includes('/') || EXTENSAO.test(texto) || /^\.[a-z]/.test(texto)
}

/** Separa em comandos simples. O que está entre aspas é conferido à parte, em conferirLinha. */
function separar(linha) {
  return linha
    .replace(/<[^<>]*>/g, '<x>')
    .replace(/"[^"]*"|'[^']*'/g, 'Q')
    .replace(/(^|\s)#.*$/, '')
    .split(/&&|\|\||[;|]/)
    .map((c) => c.trim().replace(/^\$\s+/, '').replace(/^(\w+=\S*\s+)+/, ''))
    .filter(Boolean)
}

const nomeDaPasta = (pasta) => (pasta === '.' ? './' : `${pasta}/`)

export function conferirDocumentacao(raiz) {
  const arquivos = listarArquivos(raiz)
  const existentes = new Set(arquivos)
  for (const a of arquivos) for (let p = path.posix.dirname(a); p !== '.'; p = path.posix.dirname(p)) existentes.add(p)
  const pastasDoTopo = [...new Set(arquivos.filter((a) => a.includes('/')).map((a) => a.split('/')[0]))]
  const solto = new RegExp(`(?<![\\w./@~<>-])(?:${pastasDoTopo.map((p) => p.replace(/\./g, '\\.')).join('|')})/[\\w.*<>/-]*`, 'g')

  const violacoes = []

  const existe = (citado) => {
    const caminho = path.posix.normalize(citado).replace(/\/$/, '')
    if (caminho === '.' || existentes.has(caminho) || GERADOS.some((g) => g.test(caminho))) return true
    if (!/[*<]/.test(caminho)) return false
    const regex = comoRegex(caminho)
    return [...existentes].some((a) => regex.test(a))
  }

  const pacote = (pasta) => {
    const arquivo = path.posix.join(pasta, 'package.json')
    return existentes.has(arquivo) ? JSON.parse(fs.readFileSync(path.join(raiz, arquivo), 'utf8')) : null
  }

  /** Confere um comando a partir de `pasta`. Devolve a pasta em que o próximo roda. */
  function conferirComando(comando, pasta, acusar, emBloco) {
    const [programa, ...args] = comando.split(/\s+/)
    if (programa === 'cd') {
      const destino = path.posix.join(pasta, args[0] ?? '')
      if (destino.startsWith('..')) return '.' // a raiz de outra cópia
      if (!existe(destino)) acusar(`"${comando}": a pasta ${destino} não existe`)
      return destino
    }
    if (programa === 'npm') {
      const prefixo = args.findIndex((a) => a === '--prefix' || a === '-C')
      const base = prefixo < 0 ? pasta : path.posix.join(pasta, args.splice(prefixo, 2)[1] ?? '')
      const [sub, nome] = args.filter((a) => !a.startsWith('-'))
      if (!sub) return pasta
      const pkg = pacote(base)
      const script = /^(run|run-script)$/.test(sub) ? nome : /^(test|t|start|stop|restart)$/.test(sub) ? sub.replace(/^t$/, 'test') : null
      if (!pkg) acusar(`"${comando}": não há package.json em ${nomeDaPasta(base)}`)
      else if (script && !script.includes('<') && !pkg.scripts?.[script]) acusar(`"${comando}": o script ${script} não existe em ${path.posix.join(base, 'package.json')}`)
    } else if (programa === 'npx') {
      const bin = args.find((a) => !a.startsWith('-'))
      const instalados = path.join(raiz, pasta, 'node_modules', '.bin')
      if (bin && fs.existsSync(instalados) && !fs.existsSync(path.join(instalados, bin))) acusar(`"${comando}": ${bin} não está instalado em ${nomeDaPasta(pasta)}`)
    } else if (/^(node|bash|sh)$/.test(programa)) {
      const alvo = args.find((a) => !a.startsWith('-'))
      const embutido = args.some((a) => /^(-c|-e|-p|--eval|--print)$/.test(a))
      if (alvo && !embutido && alvo !== 'Q' && !existe(path.posix.join(pasta, alvo))) acusar(`"${comando}": o arquivo ${path.posix.join(pasta, alvo)} não existe`)
    } else if (emBloco && !LIVRES.has(programa)) {
      acusar(`"${comando}": a G13 não sabe conferir "${programa}"; use um script do package.json ou ensine a regra em scripts/gates/documentacao.mjs`)
    }
    return pasta
  }

  function conferirLinha(linha, pasta, acusar, emBloco) {
    for (const [, dentro] of linha.matchAll(/["']((?:npm|npx|node|bash|sh|cd) [^"']*)["']/g)) conferirLinha(dentro, pasta, acusar, false)
    return separar(linha).reduce((atual, comando) => conferirComando(comando, atual, acusar, emBloco), pasta)
  }

  function conferirArquivo(doc) {
    const linhas = fs.readFileSync(path.join(raiz, doc), 'utf8').split('\n')
    let bloco = null // null fora de bloco; no bloco, a linguagem
    let pasta = '.'
    linhas.forEach((linha, i) => {
      const vistos = new Set()
      const acusar = (detalhe) => violacoes.push({ regra: 'G13', arquivo: doc, linha: i + 1, detalhe })
      const caminho = (citado, bases = ['.']) => {
        const limpo = citado.replace(/^@/, '').replace(/[.,]+$/, '').replace(/#.*$/, '')
        if (!limpo || vistos.has(limpo)) return
        vistos.add(limpo)
        if (!bases.some((b) => existe(path.posix.join(b, limpo)))) acusar(`o caminho ${limpo} não existe`)
      }

      const cerca = linha.match(/^\s*(?:```|~~~)\s*(\w*)/)
      if (cerca) {
        bloco = bloco === null ? cerca[1] : null
        pasta = '.'
        return
      }
      if (bloco !== null) {
        if (/^(bash|sh|shell|zsh|console)$/.test(bloco)) pasta = conferirLinha(linha, pasta, acusar, true)
      } else {
        for (const [, trecho] of linha.matchAll(/`([^`]+)`/g)) {
          if (pareceCaminho(trecho)) caminho(trecho)
          else if (/\s/.test(trecho)) conferirLinha(trecho, '.', acusar, false)
          else if (doc === INCIDENTES && /^[0-9a-f]{7,40}$/.test(trecho)) conferirCommit(trecho, acusar)
        }
        for (const [, alvo] of linha.matchAll(/\]\(([^)\s]+)\)/g)) {
          if (!/^(\w+:|#)/.test(alvo)) caminho(alvo, [path.posix.dirname(doc)])
        }
        const importado = linha.match(/^@(\S+)\s*$/)
        if (importado) caminho(importado[1], [path.posix.dirname(doc)])
      }
      for (const [citado] of linha.replace(/\]\([^)]*\)/g, ']').matchAll(solto)) caminho(citado)
    })
  }

  // Num clone raso o histórico está incompleto, e não dá para saber.
  const raso = git(raiz, 'rev-parse', '--is-shallow-repository').stdout.trim() === 'true'
  function conferirCommit(hash, acusar) {
    if (!raso && git(raiz, 'merge-base', '--is-ancestor', hash, 'HEAD').status !== 0) acusar(`o commit ${hash} não está no histórico`)
  }

  for (const doc of ['AGENTS.md', 'CLAUDE.md', 'README.md', INCIDENTES]) {
    if (!existentes.has(doc)) violacoes.push({ regra: 'G13', arquivo: doc, detalhe: 'o arquivo não existe' })
  }
  if (existentes.has('AGENTS.md')) {
    const total = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8').trimEnd().split('\n').length
    if (total > MAXIMO_DE_LINHAS) violacoes.push({ regra: 'G13', arquivo: 'AGENTS.md', detalhe: `${total} linhas; o máximo é ${MAXIMO_DE_LINHAS}. Leve o detalhe para docs/` })
  }
  if (existentes.has('CLAUDE.md') && !(fs.lstatSync(path.join(raiz, 'CLAUDE.md')).isSymbolicLink() && fs.readlinkSync(path.join(raiz, 'CLAUDE.md')) === 'AGENTS.md')) {
    violacoes.push({ regra: 'G13', arquivo: 'CLAUDE.md', detalhe: 'precisa ser um link simbólico para o AGENTS.md: ln -sf AGENTS.md CLAUDE.md' })
  }
  for (const doc of arquivos.filter((a) => /^(AGENTS|README)\.md$|^docs\/.*\.md$/.test(a))) conferirArquivo(doc)
  return violacoes
}
