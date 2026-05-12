import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth, type AuthedRequest } from '../auth.js'

const router = Router()

type Row = {
  id: number
  chapter: string | null
  difficulty: number
  kind: 'mcq' | 'fill' | 'steps'
  stem: string
  options_json: string | null
  answer: string
  accepted_json: string | null
  solution_hint: string | null
}

function publicQuestion(row: Row) {
  const options = row.options_json ? (JSON.parse(row.options_json) as string[]) : null
  return {
    id: row.id,
    chapter: row.chapter,
    difficulty: row.difficulty,
    kind: row.kind,
    stem: row.stem,
    options: row.kind === 'mcq' ? options : null,
    stepChoices: row.kind === 'steps' ? options : null
  }
}

router.get('/', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      'SELECT id, chapter, difficulty, kind, stem, options_json, answer, accepted_json, solution_hint FROM questions ORDER BY id'
    )
    .all() as Row[]
  res.json(rows.map(publicQuestion))
})

router.get('/random', requireAuth, (_req, res) => {
  const row = db
    .prepare(
      'SELECT id, chapter, difficulty, kind, stem, options_json, answer, accepted_json, solution_hint FROM questions ORDER BY RANDOM() LIMIT 1'
    )
    .get() as Row | undefined
  if (!row) return res.status(404).json({ error: '题库为空' })
  res.json(publicQuestion(row))
})

router.get('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id)
  const row = db
    .prepare(
      'SELECT id, chapter, difficulty, kind, stem, options_json, answer, accepted_json, solution_hint FROM questions WHERE id = ?'
    )
    .get(id) as Row | undefined
  if (!row) return res.status(404).json({ error: '题目不存在' })
  res.json(publicQuestion(row))
})

function normalizeFill(s: string): string {
  return s
    .replace(/\s+/g, '')
    .replace(/\\,|\\;|\\:/g, '')
    .replace(/\\left|\\right/g, '')
    .toLowerCase()
}

router.post('/attempts', requireAuth, (_req, _res) => {
  // placeholder so route mounted at /api can also access this if we change it later
})

export function attemptsRouter() {
  const r = Router()
  r.post('/', requireAuth, (req, res) => {
    const { userId } = req as AuthedRequest
    const { questionId, answer } = req.body ?? {}
    if (!questionId || answer === undefined) return res.status(400).json({ error: '参数缺失' })
    const row = db
      .prepare(
        'SELECT id, kind, answer, accepted_json, solution_hint FROM questions WHERE id = ?'
      )
      .get(Number(questionId)) as
      | { id: number; kind: Row['kind']; answer: string; accepted_json: string | null; solution_hint: string | null }
      | undefined
    if (!row) return res.status(404).json({ error: '题目不存在' })

    let isCorrect = false
    const studentAnswer = String(answer).trim()
    if (row.kind === 'mcq' || row.kind === 'steps') {
      isCorrect = studentAnswer.toUpperCase() === row.answer.toUpperCase()
    } else {
      const accepted = [row.answer]
      if (row.accepted_json) {
        try {
          const arr = JSON.parse(row.accepted_json) as string[]
          accepted.push(...arr)
        } catch {}
      }
      const norm = normalizeFill(studentAnswer)
      isCorrect = accepted.some(a => normalizeFill(a) === norm)
    }

    db.prepare(
      'INSERT INTO attempts (user_id, question_id, student_answer, is_correct) VALUES (?, ?, ?, ?)'
    ).run(userId, row.id, studentAnswer, isCorrect ? 1 : 0)

    res.json({
      isCorrect,
      correctAnswer: row.answer,
      explanationHint: row.solution_hint
    })
  })
  return r
}

export default router
