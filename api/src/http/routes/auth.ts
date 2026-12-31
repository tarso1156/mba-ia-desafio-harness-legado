import { Router } from 'express'
import type { AuthService } from '../../services/auth-service'
import { asyncHandler } from '../errors'
import { currentUser, type Tokens } from '../middlewares/auth'

export function authRoutes(auth: AuthService, tokens: Tokens) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      res.status(201).json(await auth.register(req.body))
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const user = await auth.login(req.body)
      res.json({ token: tokens.sign(user), user })
    }),
  )

  router.get(
    '/me',
    tokens.requireAuth,
    asyncHandler(async (_req, res) => {
      res.json(await auth.getProfile(currentUser(res).id))
    }),
  )

  return router
}
