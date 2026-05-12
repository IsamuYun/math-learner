export type User = {
  id: number
  username: string
  displayName: string | null
}

export type QuestionKind = 'mcq' | 'fill' | 'steps'

export type Question = {
  id: number
  chapter: string | null
  difficulty: number
  kind: QuestionKind
  stem: string
  options: string[] | null
  stepChoices: string[] | null
}

export type AttemptResult = {
  isCorrect: boolean
  correctAnswer: string
  explanationHint: string | null
}

export type ChatMessage = {
  id?: number
  role: 'user' | 'assistant'
  content: string
  imageUrl?: string | null
}

export type LlmSettings = {
  provider: 'gemini' | 'deepseek' | 'qwen' | 'openai'
  model: string
  baseUrl: string
  hasApiKey: boolean
}
