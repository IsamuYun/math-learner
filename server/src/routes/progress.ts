import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth, type AuthedRequest } from '../auth.js'

const router = Router()

router.get('/summary', requireAuth, (req, res) => {
  const { userId } = req as AuthedRequest
  const total = (db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE user_id = ?').get(userId) as { n: number }).n
  const correct = (
    db
      .prepare('SELECT COUNT(*) AS n FROM attempts WHERE user_id = ? AND is_correct = 1')
      .get(userId) as { n: number }
  ).n
  const byChapter = db
    .prepare(
      `SELECT q.chapter AS chapter,
              COUNT(*) AS total,
              SUM(a.is_correct) AS correct
         FROM attempts a
         JOIN questions q ON q.id = a.question_id
        WHERE a.user_id = ?
        GROUP BY q.chapter
        ORDER BY total DESC`
    )
    .all(userId) as { chapter: string | null; total: number; correct: number }[]
  res.json({ total, correct, byChapter })
})

router.get('/attempts', requireAuth, (req, res) => {
  const { userId } = req as AuthedRequest
  const rows = db
    .prepare(
      `SELECT a.id AS id,
              a.question_id AS questionId,
              q.stem AS stem,
              q.chapter AS chapter,
              a.is_correct AS isCorrect,
              a.created_at AS createdAt
         FROM attempts a
         JOIN questions q ON q.id = a.question_id
        WHERE a.user_id = ?
        ORDER BY a.id DESC
        LIMIT 50`
    )
    .all(userId)
  res.json(rows)
})

export default router
