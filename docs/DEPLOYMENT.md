# 部署文档

本文覆盖 `math-learner` 的本地开发、单机生产部署、环境变量、备份与升级流程。架构上是 **Vite 静态前端 + Express API + SQLite 文件**，对硬件要求极低 —— 一台 1C/1G 的小机器即可承载几十名学生的同时在线练习。

---

## 1. 总体架构

```
┌────────────┐    HTTPS    ┌─────────────┐   /api/*    ┌────────────────┐
│  浏览器     │ ──────────▶ │  Nginx /    │ ──────────▶ │  Express API    │
│ (React SPA)│ ◀────────── │  Caddy 反代  │ ◀────────── │  Node 18+       │
└────────────┘             │ 静态 + TLS  │             │  (better-sqlite3│
                            └─────────────┘             │   tsx / dist)   │
                                                        └──────┬─────────┘
                                                               │
                                                        ┌──────▼─────────┐
                                                        │ data/*.db      │
                                                        │ (SQLite WAL)   │
                                                        └────────────────┘
                                                               │
                                                        ┌──────▼─────────┐
                                                        │ Gemini /        │
                                                        │ DeepSeek / ...  │
                                                        │ (HTTPS 出站)    │
                                                        └────────────────┘
```

关键点：
- 前端是纯静态产物，可以由 Nginx、Caddy、Vercel、Cloudflare Pages 任一托管。
- 后端是单进程长跑 Node 服务，端口默认 `8787`。
- 数据库是单文件 SQLite（`server/data/math-learner.db` + WAL/SHM 两个伴随文件）。**所有持久化数据都在这一个文件夹里。**
- LLM API 走出站 HTTPS，不需要入站端口。

---

## 2. 环境变量

后端在启动时读取 `server/.env`（通过 `dotenv`）。完整变量清单：

| 变量 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- |
| `PORT` | ✗ | `8787` | API 监听端口 |
| `JWT_SECRET` | **生产环境必填** | `dev-secret-change-me` | JWT 签名密钥，泄露=所有用户被冒充 |
| `GEMINI_API_KEY` | 推荐 | 空 | 默认 LLM 的 API Key。在 [Google AI Studio](https://aistudio.google.com/apikey) 申请 |
| `GEMINI_BASE_URL` | ✗ | `https://generativelanguage.googleapis.com/v1beta/openai` | OpenAI 兼容端点 |
| `GEMINI_MODEL` | ✗ | `gemini-2.5-flash` | 默认模型 |
| `DEEPSEEK_API_KEY` | ✗ | 空 | 备选 provider，留空则用户必须在设置页自填 |
| `DEEPSEEK_BASE_URL` | ✗ | `https://api.deepseek.com/v1` | |
| `DEEPSEEK_MODEL` | ✗ | `deepseek-chat` | |
| `QWEN_API_KEY` / `QWEN_BASE_URL` / `QWEN_MODEL` | ✗ | DashScope OpenAI 兼容端点 | 同上 |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | ✗ | 官方端点 | 同上 |

**Key 优先级：** 用户在设置页填写的 Key > 服务器 `.env` 中的对应 Key。如果两个都为空，对应 provider 的对话会返回 `"还没有配置 XXX 的 API Key"` 错误。

---

## 3. 本地开发

```bash
# 一次性安装
npm install && npm --prefix server install

# 配置后端
cp server/.env.example server/.env
# 编辑 server/.env 填入 GEMINI_API_KEY

# 初始化数据库 + 种子题目和邀请码
npm --prefix server run seed

# 同时启动前端 (5173) 和后端 (8787)
npm run dev
```

`vite.config.ts` 已把 `/api` 代理到 `http://localhost:8787`，因此前端代码里直接写 `/api/...` 即可。

种子邀请码：`SHGZ-001`、`SHGZ-002`、`SHGZ-003`、`TEACHER-DEMO`（每个限用一次）。

---

## 4. 生产构建

```bash
# 安装生产依赖
npm ci && npm --prefix server ci

# 构建前端（输出到 dist/）
npm run build

# 构建后端（输出到 server/dist/）
npm --prefix server run build
```

构建产物结构：

```
dist/                           # 前端静态资源，Nginx root
├── index.html
└── assets/*.js *.css

server/
├── dist/                       # 后端编译后的 ESM
│   ├── index.js
│   ├── db.js
│   └── ...
├── data/
│   └── math-learner.db
└── .env                        # 生产环境变量（不要进 git）
```

启动生产后端：

```bash
cd server
node dist/index.js
# 或更稳：用 pm2 / systemd 管理
```

---

## 5. 单机部署（推荐：Linux + Nginx + systemd）

### 5.1 目录约定

```
/opt/math-learner/                  # 应用根目录
├── current/                        # 当前发布版本（git checkout 或解压）
│   ├── dist/
│   ├── server/dist/
│   ├── server/data/                # ⚠️ 持久化数据，部署时不要删
│   ├── server/node_modules/
│   ├── server/.env
│   └── package.json
└── backups/                        # 数据库备份
```

### 5.2 systemd 服务

`/etc/systemd/system/math-learner.service`：

```ini
[Unit]
Description=Math Learner API
After=network.target

[Service]
Type=simple
User=mathlearner
Group=mathlearner
WorkingDirectory=/opt/math-learner/current/server
EnvironmentFile=/opt/math-learner/current/server/.env
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
RestartSec=3
# 限制内存避免内存泄露拖垮主机
MemoryMax=512M

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now math-learner
sudo systemctl status math-learner
journalctl -u math-learner -f       # 看日志
```

### 5.3 Nginx 配置

`/etc/nginx/sites-available/math-learner.conf`：

```nginx
server {
    listen 80;
    server_name math.your-domain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name math.your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/math.your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/math.your-domain.com/privkey.pem;

    # 前端静态文件
    root /opt/math-learner/current/dist;
    index index.html;

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 静态资源长缓存
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # API 反代
    location /api/ {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 关键：SSE 流式聊天需要禁用缓冲
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }
}
```

**⚠️ SSE 注意事项：** `proxy_buffering off` 必须配置，否则 AI 对话会卡到完整响应结束才出现，失去打字机效果。

申请证书：`sudo certbot --nginx -d math.your-domain.com`。

### 5.4 用 Caddy 替代（更简单）

如果不需要 Nginx 复杂功能，Caddyfile 更短：

```
math.your-domain.com {
    root * /opt/math-learner/current/dist
    try_files {path} /index.html
    file_server

    handle /api/* {
        reverse_proxy 127.0.0.1:8787 {
            flush_interval -1     # SSE 不缓冲
            transport http {
                read_timeout 5m
            }
        }
    }
}
```

Caddy 自动管理 Let's Encrypt 证书。

---

## 6. 升级流程（零停机）

```bash
# 1. 在另一个目录构建新版本
ssh app@server
cd /opt/math-learner
git clone (or rsync) ./releases/$(date +%Y%m%d-%H%M%S)
cd releases/<timestamp>
npm ci && npm --prefix server ci
npm run build && npm --prefix server run build

# 2. 链接共享数据
ln -s /opt/math-learner/shared/server/.env  server/.env
ln -s /opt/math-learner/shared/server/data  server/data

# 3. 备份数据库 (见 §7)
cp /opt/math-learner/shared/server/data/math-learner.db \
   /opt/math-learner/backups/$(date +%Y%m%d-%H%M%S).db

# 4. 切换软链 + 重启
ln -sfn /opt/math-learner/releases/<timestamp> /opt/math-learner/current
sudo systemctl restart math-learner

# 5. 验证
curl -s http://127.0.0.1:8787/api/health   # 应回 {"ok":true}
```

如果 schema 有变更：

- **新增列**：`server/src/db.ts` 里的 `CREATE TABLE IF NOT EXISTS` **不会**自动加列。手工 `ALTER TABLE`，或在 db.ts 里加一段幂等的 `ALTER TABLE ... ADD COLUMN`。
- **复杂迁移**：写一次性 SQL 脚本，部署前手动执行。
- 详见 `docs/SCHEMA.md` §6 迁移策略。

---

## 7. 数据库备份与恢复

### 7.1 在线备份（推荐）

SQLite 在 WAL 模式下不能直接 `cp`（会拿到不一致的快照）。用官方的 `.backup`：

```bash
sqlite3 /opt/math-learner/shared/server/data/math-learner.db \
        ".backup '/opt/math-learner/backups/math-learner-$(date +%Y%m%d-%H%M%S).db'"
```

### 7.2 cron 每日备份

```cron
# /etc/cron.d/math-learner-backup
0 3 * * * mathlearner sqlite3 /opt/math-learner/shared/server/data/math-learner.db ".backup '/opt/math-learner/backups/math-learner-$(date +\%Y\%m\%d).db'" && find /opt/math-learner/backups -name "math-learner-*.db" -mtime +30 -delete
```

### 7.3 恢复

```bash
sudo systemctl stop math-learner
cp /opt/math-learner/backups/<某个日期>.db \
   /opt/math-learner/shared/server/data/math-learner.db
# 同时清理 -wal 和 -shm 残留
rm -f /opt/math-learner/shared/server/data/math-learner.db-wal
rm -f /opt/math-learner/shared/server/data/math-learner.db-shm
sudo systemctl start math-learner
```

---

## 8. 邀请码管理

种子脚本会写入 4 个码。运营中需要新增邀请码时：

```bash
# 方式 1：进 sqlite shell
sqlite3 server/data/math-learner.db
sqlite> INSERT INTO invite_codes (code) VALUES ('SH-2026-001'), ('SH-2026-002');
sqlite> SELECT code, used_by_user_id, is_active FROM invite_codes;

# 方式 2：批量从命令行
for i in $(seq 1 30); do
  CODE=$(openssl rand -hex 3 | tr a-z A-Z)
  sqlite3 server/data/math-learner.db "INSERT INTO invite_codes (code) VALUES ('STU-$CODE');"
done
```

禁用一个码（被分享出去了想作废）：

```sql
UPDATE invite_codes SET is_active = 0 WHERE code = 'XXX';
```

---

## 9. Docker 部署（可选）

`Dockerfile`（多阶段）：

```dockerfile
FROM node:20-alpine AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS api
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=web /app/dist ./dist
COPY --from=api /app/server ./server
ENV PORT=8787
EXPOSE 8787
VOLUME ["/app/server/data"]
WORKDIR /app/server
CMD ["node", "dist/index.js"]
```

`docker-compose.yml`：

```yaml
services:
  math-learner:
    build: .
    restart: unless-stopped
    ports:
      - "127.0.0.1:8787:8787"
    env_file: server/.env
    volumes:
      - ./data:/app/server/data
```

Docker 不托管前端静态文件 —— 仍由宿主 Nginx 直接 `try_files` 指向构建产物，避免把静态请求绕一遍 Node。

---

## 10. 健康检查与运维

| 检查项 | 方法 |
| --- | --- |
| API 存活 | `curl http://127.0.0.1:8787/api/health` → `{"ok":true}` |
| 进程状态 | `systemctl status math-learner` |
| 实时日志 | `journalctl -u math-learner -f` |
| 数据库大小 | `du -h server/data/math-learner.db*` |
| LLM 出站可达 | `curl -I https://generativelanguage.googleapis.com` |
| TLS 证书剩余天数 | `echo \| openssl s_client -servername math.xxx.com -connect math.xxx.com:443 2>/dev/null \| openssl x509 -noout -dates` |

### 10.1 告警建议

- 进程重启次数 > 3 / 小时 → 推送
- `journalctl` 出现 `LLM 请求失败` 频次飙升 → 检查 API Key / 出站
- 数据库文件 > 1GB → 看是 chat_messages 涨了还是 attempts 涨了，决定要不要归档

---

## 11. 常见问题

**Q: 学生说"AI 不回话"，刷新一下又行了。**
A: 多半是 Nginx/Caddy 的 `proxy_buffering` 没关。SSE 没有显式 `Content-Length`，nginx 默认会缓冲整个响应。检查反代配置。

**Q: SQLite 在多用户下扛得住吗？**
A: WAL 模式下，单机几百并发读 + 偶发写完全没问题。这个 app 写入量主要来自 `attempts` 和 `chat_messages`，每个学生每分钟最多十几次写，远低于 SQLite 极限。瓶颈先到 LLM API 速率。

**Q: 学生忘记密码怎么办？**
A: 当前没接邮件/短信。运维直接 SQL 重置：
```sql
-- 把密码改成 "reset123"，bcrypt hash 可以用 server 临时跑 bcrypt.hash("reset123",10) 生成
UPDATE users SET password_hash = '$2a$10$...' WHERE username = 'xxx';
```
长期方案：加邀请码重置流程或邮件链接。

**Q: 老师想看某个学生的对话历史？**
A: 数据都在 `chat_messages` 表里，按 `user_id` 过滤即可。还没做后台 UI，临时可以 SQL 查。

**Q: 切换 LLM 后报 401。**
A: 检查 Base URL 末尾不要带斜杠之外的奇怪东西；Gemini 兼容端点是 `/v1beta/openai`（不带 `/chat/completions`，后端会自己拼）。

---

## 12. 安全清单

- [ ] `JWT_SECRET` 不是默认值
- [ ] `server/.env` 权限 600，且不在 git 历史中
- [ ] SQLite 数据库文件 owner 是运行用户，权限 640
- [ ] 所有出站 LLM 请求都走 HTTPS（默认就是）
- [ ] 反向代理强制 HTTPS + HSTS
- [ ] 邀请码用足够随机的字符串（避免可猜测，比如纯数字递增）
- [ ] 备份目录权限严格（备份里有所有学生的对话 + 密码哈希）
- [ ] 长期：考虑给 `api_key` 字段加应用层加密，目前是明文存的
