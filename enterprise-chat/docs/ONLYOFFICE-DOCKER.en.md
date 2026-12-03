# OnlyOffice + SALLY Enterprise (full-Docker integration)

**English** | [简体中文](ONLYOFFICE-DOCKER.md)

Uses the **OnlyOffice Document Server Developer Edition** image: `onlyoffice/documentserver-de`.

Compared with the Community Edition, the Developer Edition supports the **Automation API** (Command Service,
DocBuilder, custom plugins, etc.) when a valid license is present. The current SALLY integration still goes through the
**session + callback** editing pipeline; Automation integration is covered in Phase 3 of
`docs/ai-office-tech-design.md`.

## Edition selection & Enterprise Edition integration (admin console)

On the **"OnlyOffice Integration"** page (`/onlyoffice-config`) in web-admin you can configure the following (stored in
the DB, taking precedence over env vars, effective immediately on save):

- **Edition** (`developer` | `enterprise`)
- **DS external URL** (the browser loads api.js / the iframe from here)
- **DS → app URL** (base address for `document.url` / `callbackUrl`)
- **App → DS URL** (base address for save-callback downloads)
- **JWT toggle and secret**; plus a **Test connection** button (DS `/healthcheck` + app → DS reachability)

Behaviour of `enterprise` mode:

1. `createConnector` is not called (the Automation API is unavailable).
2. `/api/onlyoffice/session` injects the doc-chat plugin hosted by this service
   (`/only-chat/doc-chat/config.json`) into `editorConfig.plugins.autostart`.
3. The AI sidebar and the editor talk through a **plugin bridge**: parent page postMessage → plugin
   (`scripts/plugin-bridge.js`) → `Asc.plugin.callCommand` / `executeMethod`, transparently for the upper
   `@api/doc|sheet|slide` toolchain (see `docs/onlyoffice-enterprise-integration.md`).
4. If the customer's DS version does not support `plugins.autostart`, download the zip from the **"OnlyOffice Plugins"**
   page and install it manually.

When you run `npm run dev` on the host against a standalone OnlyOffice container, `document.url` must use
`host.docker.internal`, and OnlyOffice blocks downloads from private IPs by default.

**Recommended setup**: place the enterprise app and OnlyOffice on the same `docker compose` network and let Document
Server fetch `http://app:3000/api/onlyoffice/file/...`.

## One-command start

```bash
cd enterprise-chat
cp .env.example .env   # first time: set POSTGRES_PASSWORD / JWT_SECRET / ADMIN_PASSWORD

chmod +x scripts/up-onlyoffice-stack.sh
./scripts/up-onlyoffice-stack.sh
```

The script will:

1. At the repo root, run `npm run build:enter` (includes `sally-chat` and enter add-in frontends, including the document-tab editing UI);
2. Build and start `app` + `db` + `nginx` + `onlyoffice` (**documentserver-de**);
3. Stop an existing `onlyoffice-documentserver` container first, if present, to free port 8000.

## Access

| Service | URL |
|------|------|
| SALLY | http://localhost:3000/chat |
| OnlyOffice welcome page | http://localhost:8000/welcome/ |

## Developer Edition license

1. Obtain **license.lic** from OnlyOffice (trial or commercial).
2. Pick one of the following:
   - **Mount the file** (recommended): set `ONLYOFFICE_LICENSE_FILE=/absolute/path/license.lic` in `.env`, uncomment
     the license volume mapping in `docker-compose.onlyoffice.yml`, then run `docker compose up -d`.
   - **Copy it into the data volume**: `docker cp license.lic sally-enterprise-onlyoffice:/var/www/onlyoffice/Data/license.lic`,
     then restart the container.

Without a valid license the editor may be limited or report expiry; for an online-editing POC we still recommend
confirming that the welcome page and `healthcheck` respond first.

## Environment variables (optional, `enterprise-chat/.env`)

```env
ONLYOFFICE_URL=http://localhost:8000
ONLYOFFICE_INTERNAL_URL=http://app:3000
ONLYOFFICE_DS_INTERNAL_URL=http://onlyoffice
ONLYOFFICE_JWT_SECRET=my-super-secret-jwt-key-change-me
ONLYOFFICE_DEBUG=true
ONLYOFFICE_PORT=8000
# ONLYOFFICE_LICENSE_FILE=/path/to/license.lic
```

`ONLYOFFICE_JWT_SECRET` must match the OnlyOffice container's `JWT_SECRET` (the compose file already uses the same
variable for both). Full-Docker integration keeps `ONLYOFFICE_JWT_ENABLED=false` by default so that a JWT mismatch
cannot prevent DS from fetching `document.url`.

## Verify the image and JWT

```bash
docker exec sally-enterprise-onlyoffice documentserver-jwt-status.sh
docker exec sally-enterprise-onlyoffice curl -sS http://localhost/healthcheck
```

## Verify that Document Server can fetch files

```bash
# 1. Log in to SALLY in the browser, click Edit, then copy the token inside documentUrl from the app logs
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml logs -f app | rg onlyoffice

# 2. curl from inside the OnlyOffice container (the token must not be expired)
docker exec sally-enterprise-onlyoffice curl -sS -o /tmp/t.docx -w "code=%{http_code}\n" \
  "http://app:3000/api/onlyoffice/file/<token>"
```

When the editor is opened, the app log should show `GET /file/:token — download requested` (the userAgent is **not**
curl).

## Stop

```bash
cd enterprise-chat
docker compose -f docker-compose.yml -f docker-compose.onlyoffice.yml down
```

## Standalone OnlyOffice (only-chat)

`only-chat/onlyoffice/docker-compose.yml` also uses `onlyoffice/documentserver-de:latest`. Do not run it while
`sally-enterprise-onlyoffice` is up, since both bind port 8000.
