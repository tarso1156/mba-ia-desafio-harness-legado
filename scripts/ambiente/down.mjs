// Derruba só o que a subida desta cópia iniciou. O banco e os anexos ficam guardados;
// `npm run down -- --apagar-dados` apaga os dois.
import fs from 'node:fs'
import { gravarEstado, lerEstado, PASTA_ANEXOS, PASTA_LOGS, PROJETO, travar } from './copia.mjs'
import { compose, encerrar } from './processos.mjs'

async function derrubar() {
  const args = process.argv.slice(2)
  const desconhecido = args.find((a) => a !== '--apagar-dados')
  if (desconhecido) throw new Error(`opção desconhecida: ${desconhecido}. A única é --apagar-dados.`)
  const apagar = args.includes('--apagar-dados')

  await travar()
  fs.mkdirSync(PASTA_LOGS, { recursive: true })
  const estado = lerEstado()
  const encerrados = await encerrar(estado?.processos)
  if (estado) gravarEstado({ ...estado, processos: {} })
  await compose('derrubar-banco', ['down', ...(apagar ? ['--volumes'] : [])])
  if (apagar) fs.rmSync(PASTA_ANEXOS, { recursive: true, force: true })

  console.log(`Processos encerrados: ${encerrados.join(', ') || 'nenhum estava no ar'}`)
  console.log(`Banco derrubado (projeto ${PROJETO}). ${apagar ? 'Dados e anexos apagados.' : 'Dados guardados para a próxima subida.'}`)
}

derrubar().then(
  () => process.exit(0),
  (err) => {
    console.error(`\nA derrubada falhou: ${err.message}`)
    process.exit(1)
  },
)
