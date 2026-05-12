import { db } from '../db.js'

export type LlmTextPart = { type: 'text'; text: string }
export type LlmImagePart = { type: 'image_url'; image_url: { url: string } }
export type LlmContent = string | (LlmTextPart | LlmImagePart)[]

export type LlmMessage = {
  role: 'system' | 'user' | 'assistant'
  content: LlmContent
}

export type ResolvedLlmConfig = {
  provider: 'gemini' | 'deepseek' | 'qwen' | 'openai'
  model: string
  baseUrl: string
  apiKey: string
}

const PROVIDER_DEFAULTS = {
  gemini: {
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    baseUrl: process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKey: process.env.GEMINI_API_KEY || ''
  },
  deepseek: {
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1',
    apiKey: process.env.DEEPSEEK_API_KEY || ''
  },
  qwen: {
    model: process.env.QWEN_MODEL || 'qwen-plus',
    baseUrl: process.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: process.env.QWEN_API_KEY || ''
  },
  openai: {
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    apiKey: process.env.OPENAI_API_KEY || ''
  }
} as const

export function resolveLlmConfig(userId: number): ResolvedLlmConfig {
  const row = db
    .prepare(
      'SELECT provider, model, base_url AS baseUrl, api_key AS apiKey FROM user_settings WHERE user_id = ?'
    )
    .get(userId) as
    | { provider: string; model: string | null; baseUrl: string | null; apiKey: string | null }
    | undefined

  const provider = (row?.provider as ResolvedLlmConfig['provider']) || 'gemini'
  const defaults = PROVIDER_DEFAULTS[provider]
  return {
    provider,
    model: row?.model || defaults.model,
    baseUrl: row?.baseUrl || defaults.baseUrl,
    apiKey: row?.apiKey || defaults.apiKey
  }
}

export async function* streamCompletion(
  config: ResolvedLlmConfig,
  messages: LlmMessage[]
): AsyncGenerator<string> {
  if (!config.apiKey) {
    throw new Error(
      `还没有配置 ${config.provider.toUpperCase()} 的 API Key。请到"设置"页填写，或在服务器 .env 中配置默认 Key。`
    )
  }

  const res = await fetch(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      stream: true,
      temperature: 0.5
    })
  })

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '')
    throw new Error(`LLM 请求失败 (${res.status}): ${text.slice(0, 300)}`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const raw of lines) {
      const line = raw.trim()
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') continue
      try {
        const parsed = JSON.parse(data)
        const delta: string | undefined = parsed?.choices?.[0]?.delta?.content
        if (delta) yield delta
      } catch {
        // ignore malformed SSE chunks (some providers send keep-alives)
      }
    }
  }
}
