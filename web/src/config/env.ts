const url: string | undefined = import.meta.env.VITE_API_URL

if (!url) {
  throw new Error('VITE_API_URL não definida. Rode "npm run up" na raiz do projeto, que gera o web/.env.local.')
}

export const API_URL = url
