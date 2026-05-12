# 数据库 Schema 文档

权威的 schema 定义在 `server/src/db.ts`，启动时通过 `CREATE TABLE IF NOT EXISTS` 自动建表。本文档解释每张表的语义、字段约定和数据流向，供后续扩展和迁移参考。

- **数据库引擎：** SQLite 3（`better-sqlite3`）
- **文件位置：** `server/data/math-learner.db`（伴随 `*.db-wal`、`*.db-shm`）
- **PRAGMA：** `journal_mode = WAL`、`foreign_keys = ON`
- **字符编码：** UTF-8（默认）
- **时间戳：** 全部用 SQLite 的 `datetime('now')`，存的是 **UTC** 字符串 `YYYY-MM-DD HH:MM:SS`，前端展示时若需要本地时间需自行转换

---

## 1. ER 概览

```
                ┌────────────────┐
                │ invite_codes   │
                │ (一次性邀请码)  │
                └──────┬─────────┘
                       │ used_by_user_id (一对一)
                       ▼
┌──────────────────────────────────────┐
│ users                                 │◀──────┐
│ id, username, password_hash, ...      │       │
└─────────────┬──────────────┬──────────┘       │
              │              │                  │
              │              │                  │
              │ 1:N          │ 1:N              │ 1:1
              ▼              ▼                  ▼
       ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐
       │  attempts    │ │ chat_messages│ │ user_settings    │
       │ (答题记录)    │ │ (对话历史)    │ │ (LLM 偏好)        │
       └──────┬───────┘ └──────┬───────┘ └──────────────────┘
              │                │
              │ N:1            │ N:1 (nullable)
              ▼                ▼
              ┌──────────────────┐
              │  questions       │
              │  (题库)           │
              └──────────────────┘
```

---

## 2. 表清单

| 表 | 行数预估 | 主键 | 关键索引 | 写入方 |
| --- | --- | --- | --- | --- |
| `users` | 学生数 | `id` | `UNIQUE(username)` | `/api/auth/register` |
| `invite_codes` | 老师签发量 | `id` | `UNIQUE(code)` | 运维手工 / seed |
| `questions` | 题库规模 | `id` | — | 运维 / 后续题目导入 |
| `attempts` | 学生数 × 平均答题数 | `id` | `(user_id, created_at DESC)` | `/api/attempts` |
| `chat_messages` | attempts × 10–30 | `id` | `(user_id, question_id, created_at)` | `/api/chat/stream` |
| `user_settings` | = 学生数 | `user_id` | — | `/api/settings/llm` |

---

## 3. 表详解

### 3.1 `users`

学生账号。一个账号对应一个真人学生。

| 列 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | 内部主键 |
| `username` | TEXT | NOT NULL, UNIQUE | 登录名，前端要求 ≥ 3 字符 |
| `password_hash` | TEXT | NOT NULL | bcrypt 哈希（10 轮 salt） |
| `display_name` | TEXT | nullable | 昵称，UI 优先展示，没有则降级到 username |
| `created_at` | TEXT | DEFAULT `datetime('now')` | UTC |
| `last_login_at` | TEXT | nullable | 每次 `/api/auth/login` 成功更新 |

**写入路径：** `POST /api/auth/register`（同事务内消耗一个 `invite_codes` 行并写入 `user_settings`）。

**密码强度：** 前端 minLength=6，后端无额外校验。生产环境建议加复杂度规则。

---

### 3.2 `invite_codes`

老师签发的一次性邀请码。每个码只能注册一个账号。

| 列 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `code` | TEXT | NOT NULL, UNIQUE | 邀请码字符串，写入时建议大写 |
| `created_at` | TEXT | DEFAULT `datetime('now')` | |
| `used_at` | TEXT | nullable | 被使用的时间 |
| `used_by_user_id` | INTEGER | nullable, FK → `users(id)` | 用掉这个码的学生 |
| `is_active` | INTEGER | NOT NULL DEFAULT 1 | `0` 表示运营手动作废 |

**状态判定：**
- 可注册：`is_active = 1` 且 `used_by_user_id IS NULL`
- 已使用：`used_by_user_id IS NOT NULL`
- 已作废：`is_active = 0`

**写入方：** 运维 SQL 或种子脚本。注册流程会更新 `used_at` 和 `used_by_user_id`，**不会**直接删除（保留审计痕迹）。

---

### 3.3 `questions`

题库。一道题对应一道独立练习。

| 列 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `chapter` | TEXT | nullable | 章节标签，例如 `函数`、`三角函数`、`数列`、`不等式` |
| `difficulty` | INTEGER | NOT NULL DEFAULT 3 | 1–5 主观难度 |
| `kind` | TEXT | NOT NULL | `mcq` / `fill` / `steps`，见 §3.3.1 |
| `stem` | TEXT | NOT NULL | 题面，可含 LaTeX。行内用 `$...$`，块用 `$$...$$` |
| `options_json` | TEXT | nullable | JSON 数组。mcq/steps 必填；fill 留空 |
| `answer` | TEXT | NOT NULL | 标准答案，见 §3.3.2 |
| `accepted_json` | TEXT | nullable | JSON 字符串数组。fill 题的可接受变体，例如 `["x<4","x < 4"]` |
| `solution_hint` | TEXT | nullable | 思路提示。**只喂给 LLM 当上下文**，不直接展示给学生 |
| `created_at` | TEXT | DEFAULT `datetime('now')` | |

#### 3.3.1 `kind` 取值与字段约定

| kind | options_json | answer 格式 | accepted_json |
| --- | --- | --- | --- |
| `mcq` | `["A选项文本","B选项文本",...]`（顺序对应 ABCD…） | `'A'`/`'B'`/…，比对时大小写不敏感 | 不使用 |
| `steps` | `["第一步候选 1","第一步候选 2",...]` | 同 mcq | 不使用 |
| `fill` | NULL | 字符串，例如 `'x<4'` 或 `'\frac{1}{2}'` | 可选，多写几种等价写法降低误判 |

#### 3.3.2 答题比对逻辑

- **mcq / steps**：忽略大小写直接比对（`B === b`）
- **fill**：先做归一化（去空白、去 `\,`、去 `\left/\right`、小写），然后 `answer` 与 `accepted_json` 数组中任一匹配即正确。逻辑在 `server/src/routes/questions.ts` 的 `normalizeFill()`

如果将来要加更严谨的 LaTeX 等价比较（如 `\frac{1}{2}` 等价 `0.5`），建议引入 SymPy 服务而不是在 JS 端硬写。

#### 3.3.3 LaTeX 书写约定

- **行内公式**用单 `$`：`函数 $f(x)=x^2$ 在 ...`
- **块公式**用双 `$$`：` $$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$ `
- 反斜杠在 JSON 字符串里要双写：`"$\\dfrac{1}{2}$"`
- 前端组件 `src/components/Latex.tsx` 自动分词并交给 react-katex 渲染。无法解析时回退成 `<code>` 不会崩溃

---

### 3.4 `attempts`

学生每一次提交答案的记录。

| 列 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, FK → `users(id)` | |
| `question_id` | INTEGER | NOT NULL, FK → `questions(id)` | |
| `student_answer` | TEXT | nullable | 学生提交的原始字符串（未归一化） |
| `is_correct` | INTEGER | NOT NULL | `0` / `1` |
| `created_at` | TEXT | DEFAULT `datetime('now')` | |

**索引：** `idx_attempts_user (user_id, created_at DESC)` —— 进度页按用户拉最近答题用这个索引。

**写入方：** `POST /api/attempts`（一次提交 = 一行）。

**用途：**
- 进度页统计：`/api/progress/summary`、`/api/progress/attempts`
- 后续可派生：错题本（`is_correct=0` 聚合）、章节正确率、薄弱知识点雷达图

允许同一道题多次答题；每次都新增一行。如果要做"最近一次答对"逻辑，用 `MAX(created_at) GROUP BY question_id`。

---

### 3.5 `chat_messages`

学生与 AI 老师的完整对话记录。

| 列 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, FK → `users(id)` | |
| `question_id` | INTEGER | nullable, FK → `questions(id)` | 学生在哪道题旁边发的；非题目相关聊天为 NULL |
| `role` | TEXT | NOT NULL | `user` 或 `assistant`，**不存 system prompt** |
| `content` | TEXT | NOT NULL | 完整文本，对 user 是输入原文，对 assistant 是流式拼接完的全文 |
| `image_url` | TEXT | nullable | 学生上传图片时的 base64 data URL；assistant 行恒为 NULL |
| `created_at` | TEXT | DEFAULT `datetime('now')` | |

**索引：** `idx_chat_user_q (user_id, question_id, created_at)` —— 后续要加"看历史会话"功能时按这个查。

**写入方：** `POST /api/chat/stream` 在流式响应**结束后**一次性写入 user 行和 assistant 行（同事务中两个 INSERT）。流被中断（用户关页面）时只会有 user 行无 assistant 行 —— 这是有意的，重启后下一条对话不会去衔接残缺的回复。

**空间隐患：** `image_url` 存 base64 直接膨胀数据库体积。如果图片量大，建议改成存外部对象存储（S3 / OSS）并只在表里存 URL。

---

### 3.6 `user_settings`

每个学生的 LLM 偏好。一个用户一行（`user_id` 是主键）。

| 列 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `user_id` | INTEGER | PK, FK → `users(id)` | |
| `provider` | TEXT | NOT NULL DEFAULT `'deepseek'` | ⚠️ 表 default 仍为 deepseek，但**注册流程**强制写入 `'gemini'`。新部署不受影响；老库可保留 |
| `model` | TEXT | nullable | 留空表示用 `.env` 默认 |
| `base_url` | TEXT | nullable | 留空表示用 `.env` 默认 |
| `api_key` | TEXT | nullable | ⚠️ **当前明文存储**。生产建议加应用层加密。留空时回落 `.env` 中的服务器 Key |

**provider 枚举（应用层校验，DB 不约束）：** `gemini` / `deepseek` / `qwen` / `openai`

**写入方：**
- 注册时 `INSERT (user_id, 'gemini')`
- `/api/settings/llm PUT` 时更新（如果不传 `apiKey`，会保留原值；传空串则清空回落到 `.env`）

---

## 4. 索引一览

```sql
CREATE INDEX idx_attempts_user ON attempts(user_id, created_at DESC);
CREATE INDEX idx_chat_user_q  ON chat_messages(user_id, question_id, created_at);
-- UNIQUE 索引由 UNIQUE 约束自动建立：
--   users(username)
--   invite_codes(code)
```

`attempts.question_id`、`chat_messages.role` 等在当前查询模式下没必要单独建索引；当用户量/题量上来后再按 EXPLAIN QUERY PLAN 决策。

---

## 5. 完整 DDL（与 db.ts 同步）

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS invite_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  used_at TEXT,
  used_by_user_id INTEGER REFERENCES users(id),
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter TEXT,
  difficulty INTEGER NOT NULL DEFAULT 3,
  kind TEXT NOT NULL,
  stem TEXT NOT NULL,
  options_json TEXT,
  answer TEXT NOT NULL,
  accepted_json TEXT,
  solution_hint TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  question_id INTEGER NOT NULL REFERENCES questions(id),
  student_answer TEXT,
  is_correct INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  question_id INTEGER REFERENCES questions(id),
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  provider TEXT NOT NULL DEFAULT 'deepseek',
  model TEXT,
  base_url TEXT,
  api_key TEXT
);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_user_q ON chat_messages(user_id, question_id, created_at);
```

---

## 6. 迁移策略

当前没有专门的迁移框架（如 Knex/Drizzle/Prisma）。所有 schema 变更都通过 `db.ts` 顶部的 `db.exec(...)` 启动时执行 —— 这只适用于"新增表"和"新增带 `IF NOT EXISTS` 的索引"。对**已存在表新增列**或重命名，要走显式迁移。

### 6.1 推荐流程

1. 在 `server/src/db.ts` 末尾追加幂等 SQL：
   ```ts
   // migration 2026-06-01: add tags to questions
   const cols = db.prepare(`PRAGMA table_info(questions)`).all() as { name: string }[]
   if (!cols.some(c => c.name === 'tags_json')) {
     db.exec(`ALTER TABLE questions ADD COLUMN tags_json TEXT`)
   }
   ```
2. 部署前先备份（见 `DEPLOYMENT.md §7`）
3. 启动新版本，确认日志没报错
4. 验证新列：`sqlite3 server/data/math-learner.db ".schema questions"`

### 6.2 不可逆变更

SQLite 对 `DROP COLUMN`、`RENAME COLUMN`（3.25 之前）支持很弱。如果一定要做：

```sql
BEGIN;
CREATE TABLE questions_new (... 新结构 ...);
INSERT INTO questions_new SELECT ... FROM questions;
DROP TABLE questions;
ALTER TABLE questions_new RENAME TO questions;
-- 别忘了重建索引和外键引用
COMMIT;
```

务必先备份。

---

## 7. 常用 SQL 速查

```sql
-- 看某个学生最近 20 条对话
SELECT role, substr(content, 1, 60), created_at
  FROM chat_messages
 WHERE user_id = 1
 ORDER BY id DESC LIMIT 20;

-- 按章节统计错题率（全局）
SELECT q.chapter,
       COUNT(*) AS total,
       SUM(1 - a.is_correct) AS wrong,
       ROUND(SUM(1 - a.is_correct) * 100.0 / COUNT(*), 1) AS wrong_pct
  FROM attempts a JOIN questions q ON q.id = a.question_id
 GROUP BY q.chapter ORDER BY wrong_pct DESC;

-- 找出从来没答对过的题（针对一个学生）
SELECT q.id, q.chapter, substr(q.stem, 1, 40) AS stem
  FROM questions q
 WHERE NOT EXISTS (
   SELECT 1 FROM attempts a
    WHERE a.question_id = q.id AND a.user_id = ? AND a.is_correct = 1
 );

-- 谁还没用过的邀请码
SELECT code FROM invite_codes
 WHERE used_by_user_id IS NULL AND is_active = 1;

-- 清理无主孤儿（如果将来允许删用户）
DELETE FROM attempts       WHERE user_id NOT IN (SELECT id FROM users);
DELETE FROM chat_messages  WHERE user_id NOT IN (SELECT id FROM users);
DELETE FROM user_settings  WHERE user_id NOT IN (SELECT id FROM users);
```

---

## 8. 已知约束与待办

- `user_settings.provider` 默认值仍是 `'deepseek'`（表 default），但**注册路径强制写 `'gemini'`**。如果将来直接 INSERT 而不带 provider，会回落到 deepseek。要么改 default，要么始终显式传 provider。
- `api_key` 明文存储。生产建议用 `JWT_SECRET` 派生密钥做 AES-GCM 加密。
- `chat_messages.image_url` 存 base64 数据 URL，长期会显著膨胀 DB。建议改成对象存储 URL。
- 没有"会话"维度的归集 —— 当前用 `(user_id, question_id)` 隐式聚合一次练习的对话；如果以后允许跨题对话或同一题多次重新开始，需要加 `chat_sessions` 表。
- 没有删除 `attempts` 的接口（学生不能撤销提交）。这是设计上故意的，方便审计。
