# Deploying Clask

One host, Docker Compose. Services: `postgres`, `migrate` (runs once per `up`), `app`, `worker`, `reverb`, `caddy`.

## First deploy

1. Point a DNS A record at the host. Open ports 80 and 443.
2. `cp .env.production.example .env.production`, then fill every `<placeholder>`:
   - `APP_KEY`: `docker compose run --rm --no-deps app key:generate --show`
   - `CLASK_DOMAIN` (bare hostname, Caddy gets a Let's Encrypt certificate for it) and `APP_URL=https://<domain>`
   - `POSTGRES_PASSWORD`, and the same password inside `DATABASE_URL`
   - `REVERB_APP_KEY`, `REVERB_APP_SECRET`: `openssl rand -hex 16`; `REVERB_APP_ALLOWED_ORIGINS` = your domain
3. `docker compose up -d --build`
4. Create the workspace and first admin (once):
   ```sh
   docker compose exec app /app/clask workspace:init "Acme" "Ada Lovelace" ada@example.com
   ```
   It prompts for the password. For automation set `CLASK_ADMIN_PASSWORD` in the exec environment (`-e`).
5. Invite people: `docker compose exec app /app/clask invite:create bob@example.com` prints a link valid for 7 days, single use, bound to that email.

`workspace:init` refuses to run when a workspace exists (one workspace per instance).

## Behind a Cloudflare Tunnel (no public ports)

CI publishes `ghcr.io/trickylab/clask:latest` (linux/amd64) from every green `main`, so the host never builds Rust. The compose file stays generic; host-specific bits go in untracked files next to it:

```sh
# .env
CLASK_IMAGE=ghcr.io/trickylab/clask:latest
```

```yaml
# docker-compose.override.yml: Caddy joins the network `cloudflared` runs on, publishes nothing
services:
    caddy:
        ports: !reset []
        networks:
            default:
            tunnel:
                aliases: [clask-caddy]
networks:
    tunnel:
        name: <network cloudflared is on>
        external: true
```

In `.env.production` set `APP_URL=https://<domain>` and `CLASK_DOMAIN=http://<domain>` (plain HTTP: Cloudflare terminates TLS). Cookies stay `Secure` because `APP_URL` is https.

Tunnel ingress rule (dashboard: Networks, Connectors, the tunnel, Published application routes): hostname `<domain>`, service `http://clask-caddy:80`, no Host header override (the app only answers its own host). The Caddyfile trusts private ranges, so Cloudflare's `X-Forwarded-Proto` is kept.

Deploy and upgrade: `docker compose pull && docker compose up -d`.

## Environment

| Variable | Purpose |
| --- | --- |
| `APP_KEY` | Signs cookies and sessions. Rotating it signs everyone out. |
| `APP_URL`, `CLASK_DOMAIN` | Public URL; also the only `Host` the app answers in production. |
| `DATABASE_URL`, `POSTGRES_*` | Database connection and the Postgres container's credentials. |
| `REVERB_APP_ID/KEY/SECRET` | Realtime credentials. The key is exposed to browsers; the secret never leaves the server. |
| `REVERB_HOST/PORT/SCHEME` | Where `app` and `worker` publish to Reverb inside the compose network (`reverb:8080`). Browsers use the page origin; Caddy forwards `/app/*` to Reverb. |
| `SESSION_DRIVER`, `CACHE_STORE`, `QUEUE_CONNECTION` | All `database`: no Redis needed. |

`reverb:8080` and `app:8000` are not published to the host. Only Caddy listens publicly.

## Backup and restore

State lives in two volumes: `pgdata` (everything today) and `uploads` (`/app/storage/app`, message attachments).

```sh
# backup
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > clask-$(date +%F).sql.gz
docker run --rm -v clask_uploads:/data -v "$PWD":/out alpine tar czf /out/uploads-$(date +%F).tgz -C /data .

# restore into a fresh stack (stop writers first)
docker compose stop app worker reverb caddy
gunzip -c clask-2026-01-01.sql.gz | docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose up -d
```

Restore into an empty database: drop and recreate it first (`dropdb` / `createdb`) or the import collides with existing rows. The volume name prefix (`clask_`) is the compose project name; check `docker volume ls`.

## Upgrade

Built from source: `git pull && docker compose up -d --build`. With the published image: `docker compose pull && docker compose up -d`. `migrate` runs before `app`, `worker` and `reverb` start. The framework is pinned in `docs/framework-pin.md`; do not bump it casually (0.x).

Typing indicators need `REVERB_APP_ACCEPT_CLIENT_EVENTS_FROM=members` in `.env` (the older example set `none`). Without it everything else works; the "is typing…" line just never appears.

## End-to-end test

One Playwright spec drives a real stack through Caddy: it creates an invite with the CLI, registers, joins `#general`, sends a message and checks that a second browser sees it within 2 seconds, then attaches a file (stored on the `uploads` volume) and checks the teammate can download it and find a message through search. It needs a fresh stack (the invite email and registration are single-use):

```sh
export COMPOSE_PROJECT_NAME=clask-e2e CLASK_HTTP_PORT=8081 CLASK_HTTPS_PORT=8444
docker compose up -d --build
export E2E_ADMIN_PASSWORD=$(openssl rand -hex 12)
docker compose exec -T -e CLASK_ADMIN_PASSWORD="$E2E_ADMIN_PASSWORD" app /app/clask workspace:init Acme "Ada Lovelace" admin@example.com
npx playwright install chromium
E2E_PROJECT=clask-e2e npx playwright test
docker compose down -v
```

## Footprint (measured)

Measured on Docker Desktop (arm64) after `docker compose up`, one seeded workspace, two idle browser tabs:

| | |
| --- | --- |
| Image `clask:latest` (app, worker, reverb, migrate share it) | 193 MB |
| `app` | 33 MiB RAM |
| `worker` | 16 MiB |
| `reverb` | 16 MiB |
| `caddy` | 29 MiB |
| `postgres` | 29 MiB |
| **Total idle** | **~122 MiB** |

Postgres restart (verified): `app`, `worker` and `reverb` keep running (no container restarts); a signed-in session posts again after Postgres is back.

## Local ports

Set `CLASK_HTTP_PORT` / `CLASK_HTTPS_PORT` (defaults 80/443) when something else already owns them.

## Known limits

- Reverb publishes are capped by `REVERB_MAX_REQUEST_SIZE`; the example sets 100000 so a 10,000-character message still broadcasts. Without it, long messages save but do not reach other users live.
- Reverb runs as one process with in-memory state: no horizontal scaling and connected clients reconnect on restart (the UI backfills missed messages). Fine for the intended ≤100 users.
- Broadcasts are published synchronously from the request; if Reverb is down the message is still saved and a warning is logged.
- No email: invites are links you hand over yourself.
- Attachments are capped at 10 MB each (10 per message), served only through the app after a session check, and never deleted: unsent uploads and files of deleted messages stay on the `uploads` volume. Back it up with the recipe above and watch its size.
