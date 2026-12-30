import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string(),
  PORT: z.coerce.number().int().positive(),
  WEB_ORIGIN: z.string(),
  UPLOAD_DIR: z.string(),
  JWT_SECRET: z.string().default('dev-secret'),
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().optional(),
  TRIAGE_INTERVAL_MS: z.coerce.number().default(2000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

// Variável vazia no .env vale como não definida.
const definidas = Object.fromEntries(Object.entries(process.env).filter(([, valor]) => valor !== ''))
const lido = schema.safeParse(definidas)

if (!lido.success) {
  const nomes = lido.error.issues.map((i) => i.path.join('.')).join(', ')
  throw new Error(`Configuração ausente ou inválida: ${nomes}. Rode "npm run up" na raiz do projeto, que gera o api/.env.`)
}

export const env = lido.data
