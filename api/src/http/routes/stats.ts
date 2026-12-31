import { Router } from 'express'
import type { StatsService } from '../../services/stats-service'
import { asyncHandler } from '../errors'
import { requireRole, type Tokens } from '../middlewares/auth'

export function statsRoutes(stats: StatsService, { requireAuth }: Tokens) {
  const router = Router()

  router.get(
    '/',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      res.json(await stats.getStats())
    }),
  )

  return router
}
