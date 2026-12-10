# Clask

Self-hosted, Slack-like team chat for one small team (built for up to about 100 people).

- Invite-only registration, one workspace per instance
- Public and private channels
- Realtime messages (send, edit, delete) with reconnect backfill
- Runs as one `docker compose up`: app, worker, Reverb (WebSockets), Postgres, Caddy

Built on [Laravel for Rust](https://laravel.com/rust) 0.3 (axum/tokio), Inertia + React + TypeScript + Tailwind, Postgres 16 and Reverb. The framework version is pinned in [`docs/framework-pin.md`](docs/framework-pin.md).

Not built yet: threads, reactions, mentions, unread counts, presence, direct messages, file uploads, search.

## Deploy

See [`docs/deploy.md`](docs/deploy.md): environment, first admin (`workspace:init`), invites (`invite:create`), backups, upgrades, and measured footprint (about 122 MiB RAM idle).

## Develop

Requires Rust 1.99+, Node 22+, Docker.

```sh
docker compose -f docker-compose.dev.yml up -d   # Postgres on 127.0.0.1:5433
cp .env.example .env
# In .env set:
#   DATABASE_URL=postgres://clask:clask@127.0.0.1:5433/clask
#   BROADCAST_CONNECTION=reverb
#   REVERB_APP_ID=clask          (letters, digits, - and _ only)
#   REVERB_APP_KEY, REVERB_APP_SECRET, VITE_REVERB_APP_KEY=<your own random strings>
cargo run -- key:generate
npm ci && npm run build
cargo run -- migrate:fresh --seed                # demo data, development only
cargo run -- reverb:start &                      # WebSockets on :8080
cargo run -- serve                               # http://localhost:8000
```

The seeder creates `admin@clask.test` / `password` and the invite token `demo-invite` (`/register?token=demo-invite`). It refuses to run when `APP_ENV=production`.

Checks:

```sh
cargo test              # Rust feature and unit tests (needs the dev Postgres)
npm test                # frontend unit tests
cargo clippy --all-targets && npm run check && npm run types:check
npx playwright test     # one e2e spec against a running compose stack, see docs/deploy.md
```

## License

MIT. The project started from the Laravel for Rust application skeleton, so the license keeps the Laravel Holdings Inc. copyright notice.
