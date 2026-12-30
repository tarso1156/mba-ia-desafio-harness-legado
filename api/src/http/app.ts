import express from 'express'
import cors from 'cors'
import type { AttachmentService } from '../services/attachment-service'
import type { AuthService } from '../services/auth-service'
import type { HealthService } from '../services/health-service'
import type { StatsService } from '../services/stats-service'
import type { SuggestionService } from '../services/suggestion-service'
import type { TicketService } from '../services/ticket-service'
import { errorHandler, notFoundHandler } from './errors'
import { createTokens } from './middlewares/auth'
import { attachmentRoutes } from './routes/attachments'
import { authRoutes } from './routes/auth'
import { healthRoutes } from './routes/health'
import { statsRoutes } from './routes/stats'
import { ticketRoutes } from './routes/tickets'

type AppDeps = {
  webOrigin: string
  jwtSecret: string
  health: HealthService
  auth: AuthService
  tickets: TicketService
  attachments: AttachmentService
  suggestions: SuggestionService
  stats: StatsService
}

export function createApp(deps: AppDeps) {
  const app = express()
  const tokens = createTokens(deps.jwtSecret)

  app.use(cors({ origin: deps.webOrigin }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(deps.health))
  app.use('/api/auth', authRoutes(deps.auth, tokens))
  app.use('/api/tickets', ticketRoutes(deps.tickets, deps.attachments, deps.suggestions, tokens))
  app.use('/api/attachments', attachmentRoutes(deps.attachments, tokens))
  app.use('/api/stats', statsRoutes(deps.stats, tokens))

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
