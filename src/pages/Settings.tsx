import { FormEvent, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { LlmSettings } from '../types'

const PROVIDER_DEFAULTS: Record<LlmSettings['provider'], { model: string; baseUrl: string; hint: string }> = {
  gemini: {
    model: 'gemini-2.5-flash',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    hint: '推荐：Gemini 2.5 Flash，原生多模态（图像识别可用），走 OpenAI 兼容端点。'
  },
  deepseek: {
    model: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com/v1',
    hint: 'DeepSeek-V 系列，国内直连便宜，但纯对话模型不支持图像。'
  },
  qwen: {
    model: 'qwen-plus',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    hint: '阿里云 DashScope OpenAI 兼容模式。多模态可用 qwen-vl-plus。'
  },
  openai: {
    model: 'gpt-4o-mini',
    baseUrl: 'https://api.openai.com/v1',
    hint: '国内访问需自备代理。'
  }
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<LlmSettings | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    api<LlmSettings>('/api/settings/llm').then(setSettings).catch(() => {
      setSettings({ provider: 'gemini', model: PROVIDER_DEFAULTS.gemini.model, baseUrl: PROVIDER_DEFAULTS.gemini.baseUrl, hasApiKey: false })
    })
  }, [])

  if (!settings) return <div className="h-full grid place-items-center text-ink-400">加载中…</div>

  function applyProvider(p: LlmSettings['provider']) {
    const d = PROVIDER_DEFAULTS[p]
    setSettings(s => s && { ...s, provider: p, model: d.model, baseUrl: d.baseUrl })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!settings) return
    setSaving(true)
    setMessage(null)
    try {
      const updated = await api<LlmSettings>('/api/settings/llm', {
        method: 'PUT',
        json: {
          provider: settings.provider,
          model: settings.model,
          baseUrl: settings.baseUrl,
          apiKey: apiKey || undefined
        }
      })
      setSettings(updated)
      setApiKey('')
      setMessage('已保存')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const hint = PROVIDER_DEFAULTS[settings.provider].hint

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-semibold mb-1">AI 模型设置</h1>
      <p className="text-sm text-ink-500 mb-6">
        留空 API Key 将使用服务器 .env 中的默认 Key（如已配置）。
      </p>

      <form onSubmit={save} className="card p-6 space-y-4">
        <div>
          <label className="text-sm text-ink-600">提供商</label>
          <div className="mt-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['gemini', 'deepseek', 'qwen', 'openai'] as const).map(p => (
              <button
                type="button"
                key={p}
                onClick={() => applyProvider(p)}
                className={`px-3 py-2 rounded-md border text-sm ${
                  settings.provider === p
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-ink-200 hover:border-brand-300'
                }`}
              >
                {p === 'gemini' ? 'Gemini' : p === 'deepseek' ? 'DeepSeek' : p === 'qwen' ? '通义千问' : 'OpenAI'}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-400 mt-2">{hint}</p>
        </div>

        <div>
          <label className="text-sm text-ink-600">模型名称</label>
          <input
            className="input mt-1"
            value={settings.model}
            onChange={e => setSettings({ ...settings, model: e.target.value })}
            required
          />
        </div>

        <div>
          <label className="text-sm text-ink-600">Base URL</label>
          <input
            className="input mt-1 font-mono text-sm"
            value={settings.baseUrl}
            onChange={e => setSettings({ ...settings, baseUrl: e.target.value })}
            required
          />
        </div>

        <div>
          <label className="text-sm text-ink-600">
            API Key {settings.hasApiKey && <span className="text-xs text-green-600">（已设置）</span>}
          </label>
          <input
            className="input mt-1 font-mono text-sm"
            type="password"
            placeholder={settings.hasApiKey ? '已保存，留空表示不修改' : '请输入 API Key'}
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
          {message && <span className="text-sm text-ink-500">{message}</span>}
        </div>
      </form>
    </div>
  )
}
