import type { AiClient } from '../integrations/ai-client'
import type { TicketRepository } from '../repositories/ticket-repository'

const BATCH_SIZE = 10

export class TriageService {
  constructor(
    private tickets: Pick<TicketRepository, 'listPendingTriage' | 'update'>,
    private ai: Pick<AiClient, 'classifyTicket'>,
  ) {}

  /** Classifica um lote de chamados pendentes, dos mais antigos para os mais novos. */
  async runOnce() {
    for (const ticket of await this.tickets.listPendingTriage(BATCH_SIZE)) {
      try {
        const { category, priority } = await this.ai.classifyTicket(ticket)
        await this.tickets.update(ticket.id, { category, priority, triageStatus: 'done' })
        console.log(`chamado ${ticket.id} triado: ${category}/${priority}`)
      } catch (err) {
        console.log(`falha na triagem do chamado ${ticket.id}: ${err instanceof Error ? err.message : err}`)
        await this.tickets.update(ticket.id, { triageStatus: 'failed' })
      }
    }
  }
}
