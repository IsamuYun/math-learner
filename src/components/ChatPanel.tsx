import { useEffect, useRef, useState } from 'react'
import type { AttemptResult, ChatMessage, Question } from '../types'
import { streamChat } from '../api/client'
import Latex from './Latex'

type Props = {
  question: Question
  attempt: AttemptResult | null
}

export default function ChatPanel({ question, attempt }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const lastQuestionId = useRef<number | null>(null)
  const lastAttemptKey = useRef<string | null>(null)

  // Reset chat when question changes
  useEffect(() => {
    if (lastQuestionId.current !== question.id) {
      setMessages([
        {
          role: 'assistant',
          content:
            '我们一起看看这道题。先别急着算 — 你能告诉我，这道题给了什么条件，要求的是什么吗？'
        }
      ])
      lastQuestionId.current = question.id
      lastAttemptKey.current = null
    }
  }, [question.id])

  // Auto-nudge after submission
  useEffect(() => {
    if (!attempt) return
    const key = `${question.id}:${attempt.isCorrect ? 'ok' : 'bad'}`
    if (lastAttemptKey.current === key) return
    lastAttemptKey.current = key
    const note = attempt.isCorrect
      ? '学生刚刚答对了，请用 1-2 句话肯定他，然后引导他回顾这道题的关键思路（不要直接复述答案）。'
      : '学生刚刚答错了，请不要直接告诉答案，先提一个引导性的小问题，帮助他发现自己卡在哪一步。'
    void sendInternal(note, { silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, question.id])

  // Auto-scroll
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [messages, pending])

  async function sendInternal(text: string, opts: { silent?: boolean } = {}) {
    if (pending) return
    setError(null)
    const userMsg: ChatMessage = {
      role: 'user',
      content: text,
      imageUrl: imageDataUrl
    }
    const history = messages
    const visible = opts.silent ? messages : [...messages, userMsg]
    if (!opts.silent) setMessages(visible)
    setInput('')
    const sendingImage = imageDataUrl
    setImageDataUrl(null)
    setPending(true)
    try {
      let acc = ''
      const placeholder: ChatMessage = { role: 'assistant', content: '' }
      setMessages(prev => [...visible, placeholder])
      for await (const delta of streamChat({
        questionId: question.id,
        history: history.map(m => ({ role: m.role, content: m.content })),
        message: text,
        imageDataUrl: sendingImage ?? undefined
      })) {
        acc += delta
        setMessages(prev => {
          const next = [...prev]
          next[next.length - 1] = { role: 'assistant', content: acc }
          return next
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '对话出错')
      setMessages(prev => prev.slice(0, -1))
    } finally {
      setPending(false)
    }
  }

  async function onFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      setImageDataUrl(typeof reader.result === 'string' ? reader.result : null)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 py-3 border-b border-ink-100">
        <div className="text-sm font-semibold text-ink-700">AI 数学老师</div>
        <div className="text-xs text-ink-400">不会直接给答案，只引导你思考</div>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div className={`max-w-[85%] ${m.role === 'user' ? 'bubble-user' : 'bubble-ai'}`}>
              {m.imageUrl && (
                <img src={m.imageUrl} alt="" className="rounded mb-2 max-h-40" />
              )}
              <div className="leading-relaxed">
                {m.content ? <Latex>{m.content}</Latex> : <span className="opacity-60">…</span>}
              </div>
            </div>
          </div>
        ))}
        {error && <div className="text-red-600 text-xs">{error}</div>}
      </div>

      <div className="border-t border-ink-100 p-3 space-y-2">
        {imageDataUrl && (
          <div className="flex items-center gap-2 text-xs text-ink-500">
            <img src={imageDataUrl} alt="" className="h-10 rounded border border-ink-200" />
            <span>已附加图片</span>
            <button className="text-red-500 hover:underline" onClick={() => setImageDataUrl(null)}>
              移除
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label className="btn-outline cursor-pointer px-2 py-2" title="拍照/上传">
            <span className="text-lg">📷</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => e.target.files?.[0] && onFile(e.target.files[0])}
            />
          </label>
          <textarea
            className="input flex-1 resize-none"
            rows={2}
            value={input}
            placeholder="说说你的思路或卡点…"
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                const v = input.trim()
                if (v) void sendInternal(v)
              }
            }}
            disabled={pending}
          />
          <button
            className="btn-primary"
            disabled={pending || (!input.trim() && !imageDataUrl)}
            onClick={() => {
              const v = input.trim() || (imageDataUrl ? '请帮我看看这张图里的题目' : '')
              if (v) void sendInternal(v)
            }}
          >
            发送
          </button>
        </div>
      </div>
    </div>
  )
}
