import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Question } from '../types'

export default function HomePage() {
  const [questions, setQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<Question[]>('/api/questions')
      .then(setQuestions)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-semibold">今天练点啥？</h1>
      <p className="text-ink-500 mt-1">挑一道题开始，AI 陪练不会直接给答案，会引导你一步步想清楚。</p>

      <div className="mt-8">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-sm font-semibold text-ink-600 uppercase tracking-wide">题库</h2>
          <Link to="/practice" className="text-sm text-brand-600 hover:underline">
            随机开始 →
          </Link>
        </div>
        {loading && <div className="text-ink-400 text-sm">加载中…</div>}
        {error && <div className="text-red-600 text-sm">{error}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {questions.map(q => (
            <Link
              key={q.id}
              to={`/practice/${q.id}`}
              className="card p-4 hover:border-brand-300 hover:shadow transition"
            >
              <div className="flex items-center gap-2 text-xs text-ink-500 mb-2">
                <span className="chip">{kindLabel(q.kind)}</span>
                {q.chapter && <span className="chip">{q.chapter}</span>}
                <span className="chip">难度 {q.difficulty}</span>
              </div>
              <div className="text-ink-800 line-clamp-2">{q.stem}</div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

function kindLabel(kind: Question['kind']): string {
  return kind === 'mcq' ? '选择题' : kind === 'fill' ? '填空题' : '步骤选择'
}
