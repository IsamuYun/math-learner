# 数学陪练 · 上海高中

面向上海高中数学薄弱学生的 AI 陪练 Web App。AI 不直接给答案，而是像一位耐心老师，通过分步提问、阶梯式提示和错因诊断帮助学生真正学会。

## 技术栈

- 前端：Vite + React 18 + TypeScript + Tailwind CSS + react-katex
- 后端：Express + better-sqlite3 + JWT
- LLM：默认 **Gemini 2.5 Flash**（OpenAI 兼容端点，原生多模态），可在设置页切换 Gemini / DeepSeek / 通义千问 / OpenAI

## 目录结构

```
math-learner/
├── src/                # 前端 React 应用
│   ├── pages/          # Login / Register / Home / Practice / Progress / Settings
│   ├── components/     # Layout / ChatPanel / Latex
│   ├── auth/           # AuthContext
│   └── api/            # 后端 fetch 客户端 + SSE 流
└── server/             # Express + SQLite 后端
    └── src/
        ├── routes/     # auth / questions / progress / settings / chat
        ├── llm/        # LLM 抽象 + 苏格拉底式 system prompt
        ├── db.ts       # SQLite schema 初始化
        └── seed.ts     # 邀请码 + 示例题种子
```

## 快速开始

```bash
# 1. 安装前后端依赖
npm install
npm --prefix server install

# 2. 配置后端环境变量
cp server/.env.example server/.env
# 编辑 server/.env，填入 GEMINI_API_KEY（在 https://aistudio.google.com/apikey 申请）

# 3. 写入示例题和邀请码
npm --prefix server run seed

# 4. 同时启动前端 (5173) 和后端 (8787)
npm run dev
```

种子脚本会插入下列邀请码（任选一个注册）：

- `SHGZ-001`、`SHGZ-002`、`SHGZ-003`、`TEACHER-DEMO`

每个邀请码只能使用一次。需要更多邀请码可重新跑 seed 或直接 INSERT 到 `invite_codes` 表。

## API 概览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/auth/register` | 邀请码 + 用户名 + 密码注册 |
| `POST` | `/api/auth/login` | 登录，返回 JWT |
| `GET`  | `/api/auth/me` | 当前用户信息 |
| `GET`  | `/api/questions` | 题目列表 |
| `GET`  | `/api/questions/random` | 随机一道题 |
| `GET`  | `/api/questions/:id` | 单道题 |
| `POST` | `/api/attempts` | 提交答案，返回是否正确 |
| `GET`  | `/api/progress/summary` | 总数 / 正确率 / 按章节 |
| `GET`  | `/api/progress/attempts` | 最近 50 条答题记录 |
| `GET`/`PUT` | `/api/settings/llm` | 读取 / 更新当前用户的 LLM 配置 |
| `POST` | `/api/chat/stream` | SSE 流式聊天，支持图片 base64 |

## LLM 切换

- **Gemini**（推荐，默认）：`https://generativelanguage.googleapis.com/v1beta/openai`，模型 `gemini-2.5-flash`。原生多模态，拍照识题开箱即用。
- **DeepSeek**：`https://api.deepseek.com/v1`，模型 `deepseek-chat`。国内直连便宜，但纯对话模型不支持图像。
- **通义千问**：DashScope OpenAI 兼容入口 `https://dashscope.aliyuncs.com/compatible-mode/v1`，模型 `qwen-plus` 或 `qwen-vl-plus`（多模态）。
- **OpenAI**：`https://api.openai.com/v1`，模型 `gpt-4o-mini` 等。

四家都走 OpenAI Chat Completions 协议，因此后端只有一份调用代码。多模态图片识别会以 `image_url: { url: data:image/...;base64,... }` 形式直接传给模型；选用支持视觉的模型（Gemini 2.5 Flash、qwen-vl-plus、gpt-4o-mini）即可让拍照上传生效。

## 已实现 vs 占位

已端到端打通：
- 邀请码 + 用户名 + 密码 注册 / 登录 / 会话保持
- 选择题练习页：渲染、作答、提交、记录 attempts、刷新进度
- AI 苏格拉底式对话面板：SSE 流式、KaTeX 公式渲染、拍照上传、答题后自动引导
- LLM 设置页：切换 provider / model / baseUrl / apiKey

留接口、UI 已搭好：
- 填空题（已写 normalize 比较逻辑，可继续加题）
- 步骤选择题（已写入种子第 6 题）
- 进度页（按章节统计 + 最近 50 条）

后续可扩展：题目导入工具、错题本、刷题计划、家长/教师后台。

## 文档

- [部署文档 (`docs/DEPLOYMENT.md`)](./docs/DEPLOYMENT.md) — 单机生产部署、Nginx/Caddy 反代、systemd、备份升级、Docker
- [数据库 Schema (`docs/SCHEMA.md`)](./docs/SCHEMA.md) — 全部表/字段/索引详解、迁移策略、常用 SQL
