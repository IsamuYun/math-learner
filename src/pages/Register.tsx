import { FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function RegisterPage() {
  const { register } = useAuth()
  const nav = useNavigate()
  const [inviteCode, setInviteCode] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await register(inviteCode.trim(), username.trim(), password, displayName.trim() || undefined)
      nav('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-full grid place-items-center px-4 py-16">
      <div className="w-full max-w-sm card p-8">
        <h1 className="text-xl font-semibold text-center mb-2">使用邀请码注册</h1>
        <p className="text-sm text-ink-500 text-center mb-6">
          请向老师索要邀请码后注册账号
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="text-sm text-ink-600">邀请码</label>
            <input
              className="input mt-1 font-mono tracking-wider"
              value={inviteCode}
              onChange={e => setInviteCode(e.target.value.toUpperCase())}
              required
            />
          </div>
          <div>
            <label className="text-sm text-ink-600">用户名</label>
            <input
              className="input mt-1"
              value={username}
              onChange={e => setUsername(e.target.value)}
              required
              minLength={3}
            />
          </div>
          <div>
            <label className="text-sm text-ink-600">昵称（选填）</label>
            <input
              className="input mt-1"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm text-ink-600">密码</label>
            <input
              className="input mt-1"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </div>
          {error && <div className="text-sm text-red-600">{error}</div>}
          <button className="btn-primary w-full" disabled={submitting}>
            {submitting ? '注册中…' : '注册并登录'}
          </button>
        </form>
        <div className="mt-4 text-center text-sm text-ink-500">
          已有账号？{' '}
          <Link to="/login" className="text-brand-600 hover:underline">
            去登录
          </Link>
        </div>
      </div>
    </div>
  )
}
