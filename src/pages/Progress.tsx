import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'

type ProgressRow = {
  id: number
  questionId: number
  stem: string
  chapter: string | null
  isCorrect: number
  createdAt: string
}

type Summary = {
  total: number
  correct: number
  byChapter: { chapter: string | null; total: number; correct: number }[]
}

export default function ProgressPage() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [rows, setRows] = useState<ProgressRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api<Summary>('/api/progress/summary'),
      api<ProgressRow[]>('/api/progress/attempts')
    ])
      .then(([s, r]) => {
        setSummary(s)
        setRows(r)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="h-full grid place-items-center text-ink-400">加载中…</div>

  const acc = summary && summary.total > 0 ? Math.round((summary.correct / summary.total) * 100) : 0

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <h1 className="text-2xl font-semibold">学习进度</h1>
      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4">
          <div className="text-xs text-ink-500">已练题数</div>
          <div className="text-2xl font-bold mt-1">{summary?.total ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-ink-500">正确数</div>
          <div className="text-2xl font-bold mt-1 text-green-600">{summary?.correct ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-ink-500">正确率</div>
          <div className="text-2xl font-bold mt-1">{acc}%</div>
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-ink-600 uppercase tracking-wide mb-2">按章节</h2>
        <div className="card divide-y divide-ink-100">
          {summary?.byChapter.length ? (
            summary.byChapter.map((c, i) => {
              const rate = c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0
              return (
                <div key={i} className="px-4 py-3 flex items-center justify-between text-sm">
                  <span>{c.chapter ?? '未分类'}</span>
                  <span className="text-ink-500">
                    {c.correct}/{c.total} · {rate}%
                  </span>
                </div>
              )
            })
          ) : (
            <div className="px-4 py-6 text-sm text-ink-400 text-center">还没有练习记录</div>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-ink-600 uppercase tracking-wide mb-2">最近答题</h2>
        <div className="card divide-y divide-ink-100">
          {rows.length ? (
            rows.map(r => (
              <Link
                key={r.id}
                to={`/practice/${r.questionId}`}
                className="px-4 py-3 flex items-center gap-3 hover:bg-ink-50 text-sm"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    r.isCorrect ? 'bg-green-500' : 'bg-red-400'
                  }`}
                />
                <span className="flex-1 line-clamp-1">{r.stem}</span>
                <span className="text-ink-400 text-xs">{r.chapter ?? ''}</span>
              </Link>
            ))
          ) : (
            <div className="px-4 py-6 text-sm text-ink-400 text-center">还没有练习记录</div>
          )}
        </div>
      </div>
    </div>
  )
}
