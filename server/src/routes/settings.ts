import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth, type AuthedRequest } from '../auth.js'

const router = Router()

type SettingsRow = {
  user_id: number
  provider: string
  model: string | null
  base_url: string | null
  api_key: string | null
}

function publicSettings(row: SettingsRow | undefined) {
  return {
    provider: (row?.provider as 'gemini' | 'deepseek' | 'qwen' | 'openai') ?? 'gemini',
    model: row?.model ?? '',
    baseUrl: row?.base_url ?? '',
    hasApiKey: !!row?.api_key
  }
}

router.get('/llm', requireAuth, (req, res) => {
  const { userId } = req as AuthedRequest
  const row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as
    | SettingsRow
    | undefined
  res.json(publicSettings(row))
})

router.put('/llm', requireAuth, (req, res) => {
  const { userId } = req as AuthedRequest
  const { provider, model, baseUrl, apiKey } = req.body ?? {}
  if (!['gemini', 'deepseek', 'qwen', 'openai'].includes(provider)) {
    return res.status(400).json({ error: '不支持的提供商' })
  }
  const existing = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as
    | SettingsRow
    | undefined
  const nextApiKey = apiKey === undefined ? existing?.api_key ?? null : apiKey || null
  if (existing) {
    db.prepare(
      'UPDATE user_settings SET provider = ?, model = ?, base_url = ?, api_key = ? WHERE user_id = ?'
    ).run(provider, model ?? null, baseUrl ?? null, nextApiKey, userId)
  } else {
    db.prepare(
      'INSERT INTO user_settings (user_id, provider, model, base_url, api_key) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, provider, model ?? null, baseUrl ?? null, nextApiKey)
  }
  const row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as SettingsRow
  res.json(publicSettings(row))
})

export default router
