import { env } from '../config/env'
import { createAiClient } from '../integrations/ai-client'
import { ticketRepository } from '../repositories/ticket-repository'
import { TriageService } from '../services/triage-service'

const triage = new TriageService(ticketRepository, createAiClient({ mode: env.AI_MODE, apiKey: env.OPENAI_API_KEY }))

async function loop() {
  try {
    await triage.runOnce()
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, env.TRIAGE_INTERVAL_MS)
}

// `npm run up` espera por esta mensagem para dizer que o worker está no ar.
console.log(`worker de triagem rodando a cada ${env.TRIAGE_INTERVAL_MS}ms`)
loop()
