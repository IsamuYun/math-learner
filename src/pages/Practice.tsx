import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api/client'
import type { AttemptResult, Question } from '../types'
import Latex from '../components/Latex'
import ChatPanel from '../components/ChatPanel'

export default function PracticePage() {
  const { id } = useParams()
  const [question, setQuestion] = useState<Question | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [fillValue, setFillValue] = useState('')
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setResult(null)
    setSelected(null)
    setFillValue('')
    setError(null)
    try {
      const path = id ? `/api/questions/${id}` : '/api/questions/random'
      const q = await api<Question>(path)
      setQuestion(q)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function submit() {
    if (!question) return
    const answer = question.kind === 'mcq' ? selected : fillValue.trim()
    if (!answer) return
    setSubmitting(true)
    try {
      const r = await api<AttemptResult>('/api/attempts', {
        method: 'POST',
        json: { questionId: question.id, answer }
      })
      setResult(r)
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <div className="h-full grid place-items-center text-ink-400">加载中…</div>
  if (error) return <div className="h-full grid place-items-center text-red-600">{error}</div>
  if (!question) return null

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-[1fr_420px]">
      <div className="overflow-y-auto px-4 py-6">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-2 text-xs text-ink-500 mb-3">
            <span className="chip">{kindLabel(question.kind)}</span>
            {question.chapter && <span className="chip">{question.chapter}</span>}
            <span className="chip">难度 {question.difficulty}</span>
          </div>
          <div className="card p-5">
            <div className="text-lg leading-relaxed text-ink-800">
              <Latex>{question.stem}</Latex>
            </div>

            {question.kind === 'mcq' && question.options && (
              <div className="mt-6 space-y-2">
                {question.options.map((opt, idx) => {
                  const key = String.fromCharCode(65 + idx)
                  const active = selected === key
                  return (
                    <button
                      key={key}
                      disabled={!!result}
                      onClick={() => setSelected(key)}
                      className={`w-full text-left px-4 py-3 rounded-lg border transition ${
                        active
                          ? 'border-brand-500 bg-brand-50'
                          : 'border-ink-200 hover:border-brand-300 hover:bg-ink-50'
                      } disabled:opacity-70`}
                    >
                      <span className="inline-block w-6 font-semibold text-ink-500">{key}.</span>
                      <span className="text-ink-800">
                        <Latex>{opt}</Latex>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {question.kind === 'fill' && (
              <div className="mt-6">
                <label className="text-sm text-ink-600">你的答案</label>
                <input
                  className="input mt-1"
                  value={fillValue}
                  onChange={e => setFillValue(e.target.value)}
                  placeholder="可以用 LaTeX 写公式，例如 x=\\frac{1}{2}"
                  disabled={!!result}
                />
              </div>
            )}

            {question.kind === 'steps' && question.stepChoices && (
              <div className="mt-6 space-y-2">
                <p className="text-sm text-ink-500">选出第一步最合理的做法：</p>
                {question.stepChoices.map((s, idx) => {
                  const key = String.fromCharCode(65 + idx)
                  const active = selected === key
                  return (
                    <button
                      key={key}
                      disabled={!!result}
                      onClick={() => setSelected(key)}
                      className={`w-full text-left px-4 py-3 rounded-lg border transition ${
                        active ? 'border-brand-500 bg-brand-50' : 'border-ink-200 hover:border-brand-300'
                      }`}
                    >
                      <span className="inline-block w-6 font-semibold text-ink-500">{key}.</span>
                      <Latex>{s}</Latex>
                    </button>
                  )
                })}
              </div>
            )}

            <div className="mt-6 flex items-center gap-3">
              {!result ? (
                <button className="btn-primary" disabled={submitting} onClick={submit}>
                  {submitting ? '提交中…' : '提交答案'}
                </button>
              ) : (
                <>
                  <div
                    className={`px-3 py-1.5 rounded-md text-sm font-medium ${
                      result.isCorrect ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {result.isCorrect ? '答对了 ✓' : '还不对，看看 AI 老师的提示'}
                  </div>
                  <button className="btn-outline" onClick={load}>
                    换一题
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="border-l border-ink-100 bg-white overflow-hidden">
        <ChatPanel question={question} attempt={result} />
      </aside>
    </div>
  )
}

function kindLabel(kind: Question['kind']): string {
  return kind === 'mcq' ? '选择题' : kind === 'fill' ? '填空题' : '步骤选择'
}
