import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { db } from '../db.js'
import { requireAuth, signToken, type AuthedRequest } from '../auth.js'

const router = Router()

type UserRow = {
  id: number
  username: string
  password_hash: string
  display_name: string | null
}

function publicUser(row: { id: number; username: string; display_name: string | null }) {
  return { id: row.id, username: row.username, displayName: row.display_name }
}

router.post('/register', async (req, res) => {
  const { inviteCode, username, password, displayName } = req.body ?? {}
  if (!inviteCode || !username || !password) {
    return res.status(400).json({ error: '邀请码、用户名、密码均不能为空' })
  }
  if (typeof username !== 'string' || username.length < 3) {
    return res.status(400).json({ error: '用户名至少 3 个字符' })
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: '密码至少 6 个字符' })
  }

  const invite = db
    .prepare('SELECT id, used_by_user_id, is_active FROM invite_codes WHERE code = ?')
    .get(String(inviteCode).trim().toUpperCase()) as
    | { id: number; used_by_user_id: number | null; is_active: number }
    | undefined

  if (!invite || !invite.is_active) {
    return res.status(400).json({ error: '邀请码无效' })
  }
  if (invite.used_by_user_id) {
    return res.status(400).json({ error: '邀请码已被使用' })
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username)
  if (exists) return res.status(400).json({ error: '用户名已被占用' })

  const hash = await bcrypt.hash(password, 10)

  const insert = db.transaction(() => {
    const info = db
      .prepare(
        'INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)'
      )
      .run(username, hash, displayName ?? null)
    const userId = Number(info.lastInsertRowid)
    db.prepare(
      "UPDATE invite_codes SET used_by_user_id = ?, used_at = datetime('now') WHERE id = ?"
    ).run(userId, invite.id)
    db.prepare('INSERT INTO user_settings (user_id, provider) VALUES (?, ?)').run(
      userId,
      'gemini'
    )
    return userId
  })

  const userId = insert()
  const row = db
    .prepare('SELECT id, username, display_name FROM users WHERE id = ?')
    .get(userId) as { id: number; username: string; display_name: string | null }
  res.json({ token: signToken(userId), user: publicUser(row) })
})

router.post('/login', async (req, res) => {
  const { username, password } = req.body ?? {}
  if (!username || !password) return res.status(400).json({ error: '用户名和密码不能为空' })
  const row = db
    .prepare('SELECT id, username, password_hash, display_name FROM users WHERE username = ?')
    .get(username) as UserRow | undefined
  if (!row) return res.status(401).json({ error: '用户名或密码错误' })
  const ok = await bcrypt.compare(password, row.password_hash)
  if (!ok) return res.status(401).json({ error: '用户名或密码错误' })
  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(row.id)
  res.json({ token: signToken(row.id), user: publicUser(row) })
})

router.get('/me', requireAuth, (req, res) => {
  const { userId } = req as AuthedRequest
  const row = db
    .prepare('SELECT id, username, display_name FROM users WHERE id = ?')
    .get(userId) as { id: number; username: string; display_name: string | null } | undefined
  if (!row) return res.status(404).json({ error: 'user not found' })
  res.json(publicUser(row))
})

export default router
