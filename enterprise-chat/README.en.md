# SALLY Enterprise (Self-Hosted Edition)

**English** | [简体中文](README.md)

The self-hosted web server for SALLY Enterprise, designed for deployment on a corporate intranet.
It is adapted from `desk-chat/server` (the desktop Fastify server) and uses **Fastify + PostgreSQL + JWT**,
so the whole company can run it on its own network.

- Server: Fastify 5 + TypeScript (in `server/`)
- Database: PostgreSQL 16 (bundled in Docker)
- Auth: JWT (admin + user sign-up) — replaces the desktop edition's license / online activation
- Frontend: reuses the `server/public/sally-chat` SPA (chat UI); the admin console lives in `web-admin/`
- Deployment: Docker Compose (app + postgres + redis; optional OnlyOffice / nginx load balancing)
- Published image: [sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise) (`linux/amd64`)

---

## Deployment guide (read this to run on Docker locally or on a server)

### Requirements

| Item | Notes |
|---|---|
| Docker | **Docker Engine** + **Compose v2** (`docker compose version` must work) |
| Hardware | 4 CPU cores / 8 GB RAM / 40 GB disk recommended (with OnlyOffice) |
| Ports | **3000** (SALLY) and **8000** (OnlyOffice, when online editing is enabled) by default |
| Network | **Online**: reach Docker Hub for `sallysuite/sally-enterprise` plus `postgres` / `redis` / `nginx` / `onlyoffice`. **Offline**: no internet — see [Mode 4](#mode-4-air-gapped-offline-bundle) |

### Which path should I use?

| Scenario | Mode | What you need |
|---|---|---|
| Internet, want to **run right after cloning** (recommended) | [Mode 1](#mode-1-published-image-recommended) | `sallysuite/sally-enterprise` from Docker Hub |
| Internet + **OnlyOffice co-editing** | [Mode 2](#mode-2-online-docker--onlyoffice-production) | Two compose files + `.env` |
| Internet + **modified source / local build** | [Mode 3](#mode-3-build-from-source-developers) | `docker compose up -d --build` |
| **Intranet / cannot pull images** | [Mode 4](#mode-4-air-gapped-offline-bundle) | `sally-enterprise-release-*.tar.gz` + `install.sh` |

All paths need a **`.env`** (database + JWT secrets, admin account). Online: copy [`.env.example`](.env.example) in this directory. Offline: `install.sh` generates `.env` from `release/.env.example` on first run.

---

### Mode 1: Published image (recommended)

For cloning the repo and **running immediately** — no local build. The app image is published at
[sallysuite/sally-enterprise](https://hub.docker.com/r/sallysuite/sally-enterprise).

```bash
cd enterprise-chat
cp .env.example .env
```

Edit `.env` at minimum:

- `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_PASSWORD` (never keep defaults in production)
- `ADMIN_EMAILS` (administrator emails)
- For OnlyOffice, also set `ONLYOFFICE_JWT_SECRET` (same as Mode 2)

`.env.example` already sets `SALLY_IMAGE=sallysuite/sally-enterprise:latest`; pin a version by changing it to `sallysuite/sally-enterprise:v1.1.12`.

**Pull and start:**

```bash
docker compose pull app
docker compose up -d --no-build
```

- Portal: `http://<host or localhost>:3000` (product overview, no login)
- Docs: `http://<host>:3000/docs/` (VitePress, no login)
- Workspace: `http://<host>:3000/chat`
- Admin: `http://<host>:3000/admin` (credentials from `.env`)

> **Always pass `--no-build`**, and never run `docker compose up -d --build` here. [`docker-compose.yml`](docker-compose.yml) also contains a `build:` section, so without `--no-build` Compose **falls back to building from source** when the image is missing locally (or the pull fails) instead of using the published image.

**Upgrade / restart:**

```bash
docker compose pull app
docker compose up -d --no-build
```

Data lives in the `app-data` / `pg-data` / `redis-data` volumes, so re-pulling images keeps your data.

```bash
docker compose down          # stop (volumes are kept)
docker compose logs -f app
```

> [`docker-compose.yml`](docker-compose.yml) exposes **`PORT`** through **nginx** (default 3000) so you can scale with `docker compose up -d --scale app=N` later.
> The published image is `linux/amd64` only; on ARM servers use Mode 3 to build locally, or ask for an arm64 offline bundle.

---

### Mode 2: Online Docker + OnlyOffice (production)

For **Word/Excel/PPT online co-editing**. Layer [`docker-compose.onlyoffice.yml`](docker-compose.onlyoffice.yml) on top of Mode 1.

```bash
cd enterprise-chat
cp .env.example .env
# secrets, ADMIN_*, ONLYOFFICE_JWT_SECRET
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml pull app
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --no-build
```

| URL | Purpose |
|---|---|
| `http://<host>:3000` | Product portal (intro + user/admin entry) |
| `http://<host>:3000/chat` | User workspace |
| `http://<host>:3000/admin` | Admin console |
| `http://<host>:8000/welcome/` | OnlyOffice Document Server |

On a real server, set **`ONLYOFFICE_URL`** in `.env` to an address the user's browser can reach (e.g. `http://<intranet-IP>:8000`, no trailing slash). Set **`DOMAIN_NAME`** to the SALLY site URL.

Developer Edition licensing: [OnlyOffice Docker notes](docs/ONLYOFFICE-DOCKER.en.md). If the customer already runs Document Server elsewhere, skip the overlay and configure integration in the admin console.

Dependency images (`postgres`, `redis`, `nginx`, `onlyoffice`) are still pulled from a registry; only **`sally-enterprise`** is the published application image.

---

### Mode 3: Build from source (developers)

For a cloned monorepo where you **changed the code** and need your own image.

```bash
cd enterprise-chat
cp .env.example .env    # secrets and admin account, as above
docker compose up -d --build
```

`--build` rebuilds from source and tags the result as the local `sallysuite/sally-enterprise:latest`, replacing the pulled image of the same name. The one-shot OnlyOffice script [`scripts/up-onlyoffice-stack.sh`](scripts/up-onlyoffice-stack.sh) also runs `up -d --build` and is therefore for source builds only.

Maintainers publishing a new release:

```bash
docker tag sally-enterprise:v1.1.12 sallysuite/sally-enterprise:v1.1.12
docker tag sally-enterprise:v1.1.12 sallysuite/sally-enterprise:latest
docker push sallysuite/sally-enterprise:v1.1.12
docker push sallysuite/sally-enterprise:latest
```

---

### Mode 4: Air-gapped offline bundle

No Docker Hub — only Docker on the server.

1. Obtain `sally-enterprise-release-vX.Y.Z.tar.gz` (**four** image tars: app, postgres, redis, onlyoffice).
2. On the server:

```bash
tar xzf sally-enterprise-release-v1.1.10.tar.gz
cd release
chmod +x *.sh
./install.sh
```

Full vendor/customer docs: **[release/README.en.md](release/README.en.md)** ([Chinese](release/README.md)).

Vendor build (networked build machine):

```bash
cd enterprise-chat
npm run build:amd64 -- 1.1.10
```

Offline stack uses [`release/docker-compose.yml`](release/docker-compose.yml): **no nginx**, app on port 3000, `pull_policy: never`.

---

### After startup

```bash
curl -fsS http://127.0.0.1:3000/health
docker compose ps
```

Migrations run on first start; manual run: `docker compose exec app node server/dist/migrate.js`.

---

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
├── docker-compose.onlyoffice.yml
├── release/                    # offline bundle (compose / install.sh / image tars)
└── README.md / README.en.md
```

> Compared with the hosted edition, SaaS modules such as credits / subscriptions / orders / purchases have been **removed**. Deployment: see **[Deployment guide](#deployment-guide-read-this-to-run-on-docker-locally-or-on-a-server)** above.

## Local development (without Docker)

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
| `docker compose pull app && docker compose up -d --no-build` | Start / upgrade from the published image |
| `docker compose up -d --build` | Build from source and start |
| `docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml up -d --build` | Full stack from source (with OnlyOffice) |
| `cd release && ./install.sh` | Air-gapped one-command install |
| `npm run build:amd64 -- <version>` | Vendor: build offline delivery bundle |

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
