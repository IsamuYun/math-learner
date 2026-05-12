import './db.js'
import { db } from './db.js'

const inviteCodes = ['SHGZ-001', 'SHGZ-002', 'SHGZ-003', 'TEACHER-DEMO']

const insertCode = db.prepare(
  'INSERT OR IGNORE INTO invite_codes (code) VALUES (?)'
)
for (const c of inviteCodes) insertCode.run(c)

const questions = [
  {
    chapter: '函数',
    difficulty: 2,
    kind: 'mcq',
    stem: '函数 $f(x)=\\dfrac{1}{x-2}$ 的定义域是？',
    options: ['$\\{x \\mid x \\neq 0\\}$', '$\\{x \\mid x \\neq 2\\}$', '$\\{x \\mid x > 2\\}$', '$\\mathbb{R}$'],
    answer: 'B',
    solution_hint: '分母不为零，因此 $x-2 \\neq 0$，即 $x \\neq 2$。'
  },
  {
    chapter: '函数',
    difficulty: 3,
    kind: 'mcq',
    stem: '已知 $f(x) = 2^x$，则 $f(3) - f(1) = $？',
    options: ['$4$', '$6$', '$7$', '$8$'],
    answer: 'B',
    solution_hint: '$f(3)=2^3=8$，$f(1)=2^1=2$，差为 $6$。'
  },
  {
    chapter: '三角函数',
    difficulty: 3,
    kind: 'mcq',
    stem: '$\\sin\\dfrac{7\\pi}{6}$ 的值为？',
    options: ['$\\dfrac{1}{2}$', '$-\\dfrac{1}{2}$', '$\\dfrac{\\sqrt{3}}{2}$', '$-\\dfrac{\\sqrt{3}}{2}$'],
    answer: 'B',
    solution_hint: '$\\dfrac{7\\pi}{6}$ 在第三象限，参考角为 $\\dfrac{\\pi}{6}$，正弦取负，故为 $-\\dfrac{1}{2}$。'
  },
  {
    chapter: '数列',
    difficulty: 3,
    kind: 'mcq',
    stem: '等差数列 $\\{a_n\\}$ 中，$a_1 = 2$，$a_5 = 14$，则公差 $d = $？',
    options: ['$2$', '$3$', '$4$', '$6$'],
    answer: 'B',
    solution_hint: '$a_5 = a_1 + 4d$，所以 $14 = 2 + 4d$，$d = 3$。'
  },
  {
    chapter: '不等式',
    difficulty: 2,
    kind: 'fill',
    stem: '解不等式 $2x - 5 < 3$，解集为 ______（请用 $x < $ 的形式作答）。',
    answer: 'x<4',
    accepted_json: JSON.stringify(['x < 4', 'x<4']),
    solution_hint: '两边同时加 $5$，再除以 $2$，得 $x < 4$。'
  },
  {
    chapter: '函数',
    difficulty: 4,
    kind: 'steps',
    stem: '求函数 $f(x) = x^2 - 4x + 7$ 在区间 $[0, 5]$ 上的最小值。第一步最合理的做法是？',
    options: [
      '直接代入端点 $f(0)$ 和 $f(5)$，取较小者',
      '配方为 $f(x)=(x-2)^2+3$，判断顶点是否在区间内',
      '求导 $f\'(x)=2x-4$，令其等于 $0$',
      '画出函数图像观察'
    ],
    answer: 'B',
    solution_hint: '配方法把二次函数化为顶点式，能立刻看出对称轴 $x=2$ 是否在 $[0,5]$ 内。'
  }
] as const

const insertQ = db.prepare(`
  INSERT INTO questions (chapter, difficulty, kind, stem, options_json, answer, accepted_json, solution_hint)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`)

const existing = (db.prepare('SELECT COUNT(*) AS n FROM questions').get() as { n: number }).n
if (existing === 0) {
  for (const q of questions) {
    insertQ.run(
      q.chapter,
      q.difficulty,
      q.kind,
      q.stem,
      'options' in q && q.options ? JSON.stringify(q.options) : null,
      q.answer,
      'accepted_json' in q && q.accepted_json ? q.accepted_json : null,
      q.solution_hint
    )
  }
  console.log(`[seed] inserted ${questions.length} questions`)
} else {
  console.log(`[seed] questions table already has ${existing} rows, skipping`)
}

console.log('[seed] invite codes available:')
for (const c of inviteCodes) console.log('  -', c)
