# SALLY Enterprise (Self-Hosted Edition)

**English** | [简体中文](README.md)

The self-hosted web server for SALLY Enterprise, designed for deployment on a corporate intranet.
It is adapted from `desk-chat/server` (the desktop Fastify server) and uses **Fastify + PostgreSQL + JWT**,
so the whole company can run it on its own network.

- Server: Fastify 5 + TypeScript (in `server/`)
- Database: PostgreSQL 16 (bundled in Docker)
- Auth: JWT (admin + user sign-up) — replaces the desktop edition's license / online activation
- Frontend: reuses the `server/public/sally-chat` SPA (chat UI); the admin console lives in `web-admin/`
- Deployment: Docker Compose (app + postgres + volume)

## Directory layout

```
enterprise-chat/
├── server/          # Server (Fastify, standalone Node project)
│   ├── package.json
│   ├── src/         # Server source
│   ├── public/      # Static assets (sally-chat SPA + admin/ build output)
│   ├── dist/        # esbuild bundle output
│   ├── data/        # Runtime data (uploads / projects / skills / MCP config)
│   └── tsconfig.json / build-bundle.mjs / ecosystem.config.js / .env(.example)
├── web-admin/       # Admin console frontend (Vite + React, builds into server/public/admin)
├── Dockerfile
├── docker-compose.yml
└── README.md        # Chinese version (English version: README.en.md)
```

> Compared with the hosted edition, SaaS modules such as credits / subscriptions / orders / purchases have been **removed**.

## Quick start (Docker)

```bash
cp .env.example .env
# edit .env: POSTGRES_PASSWORD / JWT_SECRET / ADMIN_EMAILS / ADMIN_PASSWORD

docker compose up -d --build
# open http://localhost:3000
```

On first start (and on every version upgrade) the container entrypoint runs database migrations before starting the
service:

1. Connect to PostgreSQL and sync the schema (`sequelize.sync`), holding a PostgreSQL advisory lock for the whole
   run, so multi-instance / rolling deploys / concurrent `--scale` startups never collide.
2. Create the initial admin account from `ADMIN_EMAILS` / `ADMIN_PASSWORD`
   (existing accounts are left untouched and passwords are never reset; to force a reset, set
   `FORCE_RESET_ADMIN_PASSWORD=true` and re-run the migration).

You can also run the migration on its own: `docker compose exec app node server/dist/migrate.js`

> The same applies to multi-instance deployments (PM2 cluster / multiple containers): application startup only
> checks database connectivity, while migrations and seed data are run centrally by `npm run migrate`
> (or the container entrypoint).

## Local development

```bash
cd server
npm install
cp .env.example .env.local   # point this at your local Postgres
npm run dev                  # tsx watch
```

## Common scripts

| Command | Description |
|---|---|
| `cd server && npm run dev` | Development mode (hot reload) |
| `cd server && npm run build` | Compile TS into `server/dist/` |
| `cd server && npm start` | Run the compiled output |
| `cd server && npm run build:docker` | Build the Docker image |
| `docker compose up -d --build` | One-command deployment (from the project root) |

## Environment variables

See `.env.example`; the core variables are:

- `DATABASE_TYPE=postgres` (fixed)
- `POSTGRES_*`: database connection
- `JWT_SECRET`: JWT signing secret (required in production)
- `ADMIN_EMAILS` / `ADMIN_PASSWORD`: initial administrator
- `ENABLE_REGIST`: whether to allow self-service user sign-up
- `DATA_DIR`: data directory for uploads / projects / skills / MCP config
- Optional LLM keys (`OPENAI_*` / `DEEPSEEK_*` / `SILICONFLOW_*` …)

### Permission modes (agent shell)

- All three permission levels in the dropdown (read-only / workspace-write / full-access) are selectable by default;
  `full-access` is only actually granted when **both** conditions below hold — otherwise the server automatically
  degrades to `workspace-write` (per-command approval, which does not affect normal use):
  1. `SHELL_ALLOW_FULL_ACCESS=true` (explicitly enabled by an admin; off by default);
  2. Landlock sandbox available: Linux host kernel ≥ 5.13 with Landlock enabled
     (Ubuntu 22.04 / Debian 12 / RHEL 9 satisfy this by default).
- You can pre-check inside the container before deployment: `/app/server/dist/landlock-exec --probe` —
  exit 0 = Landlock available; exit 126 = kernel does not support it (the degraded path is used).
- `SHELL_LANDLOCK=off`: force-disable the sandbox (full-access degrades accordingly).

## Differences vs. the desktop edition / hosted edition

| Item | Desktop server | Hosted edition (vendor-managed) | This self-hosted edition |
|---|---|---|---|
| Web framework | Fastify | Next.js | **Fastify** |
| Database | SQLite (switchable to PG) | Postgres | **Postgres** |
| Auth | RSA license / online activation | NextAuth (JWT) | **JWT (local)** |
| Credits / subscription / purchases | None | Yes | **None** |
| Chat / models / agents / knowledge base | Yes | Yes | **Yes** |
| Admin console | Desktop admin | Full SaaS console | **Yes (`/admin`)** |

## Admin console

The system-level admin console (`/admin`): once signed in, administrators can manage users, global models, and site
settings, and view overview statistics.

- URL: `http://<host>:<port>/admin`
- Sign-in: use the administrator account bootstrapped from `ADMIN_EMAILS` / `ADMIN_PASSWORD`, or an account added /
  promoted in the console.
- Features: overview (users / admins / sessions / messages / model statistics), user management (create, edit,
  delete, enable / disable, promote to admin), model management (global model CRUD), site settings (site name,
  domain, open registration).
- API: everything goes through `/api/admin/*`, and the server validates `isAdmin` on every request
  (non-admins receive 403).
- Difference from `sally-chat`: `sally-chat` is the end-user chat app with a personal console (configure your own
  models / memory / plugins); `/admin` is the system-level console for administrators. The two are independent.

The frontend source lives in `web-admin/` (Vite + React + TypeScript + Tailwind CSS + shadcn/ui, the same stack as
`packages/chat-list`) and builds into `server/public/admin/`:

```bash
cd web-admin
npm install
npm run build   # output goes to ../server/public/admin
```

Local development (hot reload + proxy to the backend):

```bash
cd web-admin
npm run dev     # http://localhost:5173, /api and /auth are proxied to 127.0.0.1:3100
```

## Reverse-proxy recommendations

On an intranet, we recommend fronting the app with Nginx / Caddy and enabling HTTPS:

```nginx
server {
  listen 443 ssl;
  server_name chat.example.com;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

(SSE streaming needs a long-lived connection — do not disable `Connection: upgrade` or enable buffering.)
