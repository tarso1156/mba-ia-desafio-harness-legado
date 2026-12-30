import type { NextFunction, Request, Response } from 'express'
import jwt, { type JwtPayload } from 'jsonwebtoken'
import type { CurrentUser, Role } from '../../domain/user'

export function createTokens(secret: string) {
  return {
    sign(user: CurrentUser) {
      return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '8h' })
    },

    requireAuth(req: Request, res: Response, next: NextFunction) {
      const header = req.headers.authorization
      if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
      }
      try {
        const payload = jwt.verify(header.slice(7), secret) as JwtPayload
        res.locals.user = { id: payload.sub, role: payload.role }
        next()
      } catch {
        return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
      }
    },
  }
}

export type Tokens = ReturnType<typeof createTokens>

/** Usuário do token. Só vale em rota que passou por requireAuth. */
export function currentUser(res: Response): CurrentUser {
  return res.locals.user
}

export function requireRole(...roles: Role[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(res)?.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}
