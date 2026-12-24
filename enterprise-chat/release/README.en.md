# SALLY Enterprise — Offline (Air-Gapped) Deployment Guide

**English** | [简体中文](README.md)

Deployment instructions for servers on an **intranet / air-gapped** network. The customer's server only needs Docker
installed; no internet access is required and the source code is never exposed.

> For **online** Docker (registry pull, source build, or `SALLY_IMAGE`), see **[../README.en.md](../README.en.md)** —
> **Deployment guide**. This file is only for the **offline tar bundle**.

## 1. Deliverables

```
sally-enterprise-release/
├── images/                    # ← the vendor drops the image tars here (see section 2; all 4 required)
│   ├── sally-enterprise-vX.X.X.tar        # app image (docker save)
│   ├── postgres-16-alpine.tar             # db image (docker save)
│   ├── redis-7-alpine.tar                 # Redis (agent-loop / multi-replica state)
│   └── onlyoffice-documentserver-de.tar   # OnlyOffice Document Server (DE)
├── docker-compose.yml         # app + postgres + redis + onlyoffice; pull_policy: never
├── lib-offline.sh               # offline image checks (install / build)
├── .env.example               # config template (.env is generated on first install)
├── install.sh                 # one-command install
├── upgrade.sh                 # version upgrade
├── backup.sh                  # data backup
├── uninstall.sh               # uninstall
└── README.md / README.en.md   # this guide (Chinese / English)
```

> Note: `build.sh` is the **vendor-side** packaging script and only needs to stay on the build machine; shipping it
> with the release does no harm, but the customer does not need it to install.

**Customer environment requirements**: Docker installed (including Docker Compose v2 — `docker compose version` must
work). Recommended hardware: 4 CPU cores / 8 GB RAM / 40 GB disk to start (including OnlyOffice; scale up according
to concurrency).

---

## 2. Vendor: how to export the offline image tars

Run this on a **networked build machine** (the customer's server does not need this step).

### Option 1 (recommended): one-command packaging script

```bash
cd enterprise-chat/release
./build.sh 1.0.0                    # builds x86_64 (linux/amd64) by default
# if the customer's server is arm64:
PLATFORM=linux/arm64 ./build.sh 1.0.0
```

You can also run it from the monorepo root: `cd enterprise-chat && npm run build:amd64` (builds the app image,
exports **four** image tars into `release/images/`, then creates `sally-enterprise-release-v*.tar.gz`).

Before packaging, make sure the **enterprise frontends** (sally-chat and friends) have already been built into
`enterprise-chat/server/public/` — the app image COPYs that directory.

The script does the following automatically: build the app image (tagged `sally-enterprise:latest`) → export the app,
postgres, redis, and OnlyOffice tars into `release/images/` (packaging fails if any is missing).

### Option 2: manual steps

```bash
# 1) Build the image (the build context is the monorepo root mate-chat, same as docker-compose.yml).
#    Note: you MUST tag it :latest to match the image name in docker-compose.yml,
#    otherwise after the customer loads the image offline, docker compose cannot
#    find it and the installation fails.
cd /path/to/mate-chat
#    x86_64 servers:
docker build --platform=linux/amd64 -f enterprise-chat/Dockerfile -t sally-enterprise:latest .
#    arm64 servers:
docker build --platform=linux/arm64 -f enterprise-chat/Dockerfile -t sally-enterprise:latest .

# 2) Optional: keep an extra versioned reference tag (does not affect compose)
docker tag sally-enterprise:latest sally-enterprise:v1.0.0

# 3) Export all four images (app from `latest`; version only in the file name):
docker save -o release/images/sally-enterprise-v1.0.0.tar sally-enterprise:latest
docker pull --platform=linux/amd64 postgres:16-alpine
docker save -o release/images/postgres-16-alpine.tar postgres:16-alpine
docker pull --platform=linux/amd64 redis:7-alpine
docker save -o release/images/redis-7-alpine.tar redis:7-alpine
docker pull --platform=linux/amd64 onlyoffice/documentserver-de:latest
docker save -o release/images/onlyoffice-documentserver-de.tar onlyoffice/documentserver-de:latest
```

> **Air-gapped customers**: verify all four tars are present before handoff. `./install.sh` checks them and runs
> `docker compose up -d --pull never`; each service also sets `pull_policy: never`. Nginx is not bundled (single
> instance exposes the app port directly; use the customer's reverse proxy for HTTPS if needed).

> ⚠️ **The architecture must match**: if the customer's server is x86_64 (the most common case), use
> `--platform=linux/amd64`. If you build on Apple Silicon the default output is arm64, which will not run when copied
> to an x86 server. Check the architecture with `uname -m` (x86_64 / aarch64).
>
> ⚠️ **The tag must be `:latest`**: the app service in `docker-compose.yml` is declared as
> `image: sally-enterprise:latest`. If you export it under another tag such as `v1.0.0`,
> the customer's `install.sh` / `upgrade.sh` will fail on `docker compose up -d` because the
> `latest` image cannot be found (and the release directory has no source code to build from).

---

## 3. Installation (customer)

Copy the whole `sally-enterprise-release/` directory to the server (USB stick / intranet share), then:

```bash
cd sally-enterprise-release
chmod +x *.sh
./install.sh
```

The script automatically: checks Docker → verifies four image tars → `docker load` → verifies local image tags →
generates `.env` (**interactive terminals prompt for the admin password**; optional Postgres password or auto-generate;
JWT-related secrets are always auto-generated) →
runs `docker compose up -d --pull never` → performs a health check.

For non-interactive installs set `INSTALL_NONINTERACTIVE=1` or `INSTALL_AUTO_PASSWORDS=1` to skip prompts and use
random secrets.

Once it finishes, open:

- Chat app: `http://<server-intranet-IP>:3000`
- Admin console: `http://<server-intranet-IP>:3000/admin`
- OnlyOffice welcome page: `http://<server-intranet-IP>:8000/welcome/` (port from `ONLYOFFICE_PORT` in `.env`)
- The admin email is `ADMIN_EMAILS` in `.env` (defaults to `admin@example.com`); `ADMIN_PASSWORD` is set during the
  interactive first install

**OnlyOffice online editing**: set `ONLYOFFICE_URL` in `.env` to a Document Server address reachable from the user's
browser (e.g. `http://<intranet-IP>:8000`, no trailing slash) — simply using a different port from `DOMAIN_NAME`
(the SALLY site) is enough. Developer Edition requires a **license.lic** from OnlyOffice mounted into the container
(see [OnlyOffice Docker notes](../docs/ONLYOFFICE-DOCKER.en.md)).

### Customize before installing (optional)

Edit `.env` before running (or edit it after the first run and re-run `docker compose up -d`):

| Variable | Description |
|---|---|
| `PORT` | Public port (default 3000) |
| `ADMIN_EMAILS` | Administrator emails, comma-separated |
| `ENABLE_REGIST` | Whether to allow self-service user sign-up (true/false) |
| `DOMAIN_NAME` | Address users use to reach SALLY |
| `ONLYOFFICE_URL` | Address the browser loads the OnlyOffice scripts from (usually `http://<IP>:8000`) |
| `ONLYOFFICE_PORT` | Public Document Server port (default 8000) |
| `SITE_NAME` | Site name |
| `POSTGRES_USER` / `POSTGRES_DATABASE` | Database user / database name (must be set before the first start) |

> Note: `POSTGRES_USER` / `POSTGRES_DATABASE` must be decided **before the database is created for the first time** —
> changing them later leaves the app unable to connect.

---

## 4. Upgrade

```bash
# Option 1: the new image tar is already in the images/ directory
./upgrade.sh

# Option 2: point at an image tar explicitly
./upgrade.sh /path/to/sally-enterprise-v1.1.0.tar
```

An upgrade recreates the containers; **data lives in volumes and is not lost**.

> If the new version changes the database schema, take a backup first and confirm with the vendor that migration
> steps are provided before upgrading.

---

## 5. Backup and restore

```bash
./backup.sh          # backs up the database + the app-data volume into backups/<timestamp>/
                     # keeps the 7 most recent by default; override with KEEP=14
```

Restore (example):

```bash
cd sally-enterprise-release
docker compose exec -T db psql -U sally sallysuite < backups/<timestamp>/db.sql
# restoring the app-data volume: unpack app-data.tar.gz back into the volume (stop the app service first)
```

We recommend scheduling backups (one cron run per day):

```cron
0 2 * * * cd /opt/sally-enterprise-release && ./backup.sh >> backups/cron.log 2>&1
```

---

## 6. Uninstall

```bash
./uninstall.sh            # stop the containers, keep the data volumes (reinstall at any time)
./uninstall.sh --purge    # stop and delete all data volumes (data is permanently lost!)
```

---

## 7. FAQ

1. **`docker compose` not found**: the customer's Docker version is too old and lacks the compose plugin. Install the
   Docker Compose v2 plugin (offline: download the binary for the right architecture to
   `/usr/local/lib/docker/cli-plugins/docker-compose` and make it executable).
2. **`required variable ... is missing`**: `release/.env` is missing or incomplete. Re-run `./install.sh` (it will
   regenerate the file), or make sure `POSTGRES_PASSWORD` / `JWT_SECRET` / `ADMIN_PASSWORD` all have values in `.env`.
3. **Port 3000 is already in use**: change `PORT` in `.env` (e.g. `PORT=8080`) and run `docker compose up -d`.
4. **The container keeps restarting / the health check fails**: inspect `docker compose logs app` and
   `docker compose logs db`.
5. **Chat streaming hangs (when reverse-proxied through Nginx with HTTPS)**: you must preserve the `Upgrade` /
   `Connection` headers and disable buffering, for example:
   ```nginx
   location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_buffering off;
   }
   ```
