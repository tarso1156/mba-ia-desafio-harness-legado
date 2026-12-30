import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'WEB_')
  return {
    plugins: [react()],
    server: {
      // Definida por `npm run up`, uma por cópia do repositório.
      port: Number(env.WEB_PORT) || undefined,
      strictPort: true,
    },
  }
})
