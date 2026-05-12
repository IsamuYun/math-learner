import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import authRouter from './routes/auth.js'
import questionsRouter, { attemptsRouter } from './routes/questions.js'
import progressRouter from './routes/progress.js'
import settingsRouter from './routes/settings.js'
import chatRouter from './routes/chat.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '10mb' }))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.use('/api/auth', authRouter)
app.use('/api/questions', questionsRouter)
app.use('/api/attempts', attemptsRouter())
app.use('/api/progress', progressRouter)
app.use('/api/settings', settingsRouter)
app.use('/api/chat', chatRouter)

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err)
  res.status(500).json({ error: err.message || '服务器内部错误' })
})

const PORT = Number(process.env.PORT || 8787)
app.listen(PORT, () => {
  console.log(`[math-learner] api listening on http://localhost:${PORT}`)
})
