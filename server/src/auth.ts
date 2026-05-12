import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me'

export type AuthedRequest = Request & { userId: number }

export function signToken(userId: number): string {
  return jwt.sign({ uid: userId }, SECRET, { expiresIn: '30d' })
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录' })
  }
  const token = header.slice('Bearer '.length)
  try {
    const payload = jwt.verify(token, SECRET) as { uid: number }
    ;(req as AuthedRequest).userId = payload.uid
    next()
  } catch {
    res.status(401).json({ error: '登录已过期，请重新登录' })
  }
}
