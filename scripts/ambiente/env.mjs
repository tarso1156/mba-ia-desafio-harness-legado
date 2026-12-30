// Arquivos de ambiente gerados: api/.env e web/.env.local.
import fs from 'node:fs'
import path from 'node:path'
import { parseEnv } from 'node:util'
import { PASTA_ANEXOS, RAIZ } from './copia.mjs'

const ler = (arquivo) => (fs.existsSync(arquivo) ? parseEnv(fs.readFileSync(arquivo, 'utf8')) : {})

function gravar(arquivo, variaveis) {
  const linhas = Object.entries(variaveis).map(([nome, valor]) => {
    const aspas = /^[\w:/.@,+-]*$/.test(valor) ? '' : valor.includes('"') ? "'" : '"'
    return `${nome}=${aspas}${valor}${aspas}`
  })
  fs.writeFileSync(arquivo, `# Gerado por npm run up.\n${linhas.join('\n')}\n`)
}

export function gerarEnv(portas) {
  const banco = `postgresql://balcao:balcao@127.0.0.1:${portas.db}`
  const arquivoApi = path.join(RAIZ, 'api', '.env')
  const api = {
    ...ler(path.join(RAIZ, 'api', '.env.example')),
    ...ler(arquivoApi),
    DATABASE_URL: `${banco}/balcao`,
    DATABASE_URL_TEST: `${banco}/balcao_test`,
    PORT: String(portas.api),
    WEB_ORIGIN: `http://localhost:${portas.web}`,
    UPLOAD_DIR: PASTA_ANEXOS,
  }
  const web = { VITE_API_URL: `http://localhost:${portas.api}`, WEB_PORT: String(portas.web) }
  gravar(arquivoApi, api)
  gravar(path.join(RAIZ, 'web', '.env.local'), web)
  return { api, web }
}
