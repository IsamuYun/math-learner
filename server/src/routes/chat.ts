import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth, type AuthedRequest } from '../auth.js'
import { resolveLlmConfig, streamCompletion, type LlmMessage } from '../llm/index.js'
import { SOCRATIC_SYSTEM_PROMPT, questionContext } from '../llm/prompts.js'

const router = Router()

type HistoryItem = { role: 'user' | 'assistant'; content: string }

function sse(res: import('express').Response, payload: unknown) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`)
}

router.post('/stream', requireAuth, async (req, res) => {
  const { userId } = req as AuthedRequest
  const { questionId, history, message, imageDataUrl } = req.body ?? {}
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: '消息不能为空' })
  }

  let questionRow:
    | { id: number; kind: string; stem: string; chapter: string | null }
    | undefined
  if (questionId) {
    questionRow = db
      .prepare('SELECT id, kind, stem, chapter FROM questions WHERE id = ?')
      .get(Number(questionId)) as
      | { id: number; kind: string; stem: string; chapter: string | null }
      | undefined
  }

  const messages: LlmMessage[] = [{ role: 'system', content: SOCRATIC_SYSTEM_PROMPT }]
  if (questionRow) {
    messages.push({
      role: 'system',
      content: questionContext(questionRow.stem, questionRow.kind, questionRow.chapter)
    })
  }
  for (const h of (history as HistoryItem[]) ?? []) {
    if (h?.role === 'user' || h?.role === 'assistant') {
      messages.push({ role: h.role, content: String(h.content ?? '') })
    }
  }

  if (imageDataUrl) {
    messages.push({
      role: 'user',
      content: [
        { type: 'text', text: message },
        { type: 'image_url', image_url: { url: imageDataUrl } }
      ]
    })
  } else {
    messages.push({ role: 'user', content: message })
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()

  const config = resolveLlmConfig(userId)

  let assistantText = ''
  try {
    for await (const delta of streamCompletion(config, messages)) {
      assistantText += delta
      sse(res, { delta })
    }
    db.prepare(
      'INSERT INTO chat_messages (user_id, question_id, role, content, image_url) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, questionRow?.id ?? null, 'user', message, imageDataUrl ?? null)
    db.prepare(
      'INSERT INTO chat_messages (user_id, question_id, role, content) VALUES (?, ?, ?, ?)'
    ).run(userId, questionRow?.id ?? null, 'assistant', assistantText)
    sse(res, { done: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : '对话出错'
    sse(res, { error: msg })
  } finally {
    res.end()
  }
})

export default router
