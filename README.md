# Lio

**Check requests** calls the read-only `requestCount` tRPC procedure.
Drizzle connects to PostgreSQL on the server. The first migration enables
pgvector and creates the requests table. No embedding service is required.

## Run the whole app in Docker

With Docker Desktop or Docker Engine and Compose installed, run

```sh
docker compose up --build -d --wait
```

Open [Lio](http://localhost:3001). The app waits for PostgreSQL, applies
pending migrations and starts the Vite development server. Compose checks
the request count query before reporting the app as healthy.

Only the app port is published, on loopback. Set `LIO_PORT` to change it.
No host Node.js installation or .env file is required. Compose uses
`POSTGRES_PASSWORD` if set, otherwise it uses `lio_local` for local development.
Choose the password before first startup. The container connects to the
private database at `db:5432` and ignores the host's `DATABASE_URL`.

Repeat the startup command after code changes to rebuild the image.
Use `docker compose logs -f app` to follow the server logs.
Run `docker compose down` to stop the stack and keep its database volume.
Adding `--volumes` permanently deletes the stack's data.

## Run Node.js on the host

This workflow uses the original `lio` Compose project and database volume.
The isolated `lio-stack` project keeps its own data, so both can run together.

Use Node.js 24 or later and start Docker with Compose. On a fresh checkout run

```sh
npm ci
cp -n .env.example .env
npm run db:up
npm run db:migrate
npm run dev
```

Open [Lio](http://localhost:3000). The database listens on 127.0.0.1:5433.
`npm run db:down` stops the local stack and preserves the data volume.
Use `npm run db:up` to restart it. The example credentials are for local
development only. Keep the password in both entries consistent before first startup.

If Docker Desktop on macOS cannot find docker-credential-desktop, run
`export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"`
before starting the database.

## Production

Provision PostgreSQL with pgvector available and configure backups and recovery.
Set `DATABASE_URL` in the server environment with a restricted application role
and verified TLS. Supply `MIGRATION_DATABASE_URL` only to the release job
if migrations require a separate role. Have the administrator enable the
vector extension first if the migration role lacks permission.
Run `npm run db:migrate` once per release before starting application instances.

## Development

Edit `src/server/schema.ts`, run `npm run db:generate`, review the SQL under
`drizzle/postgres`, then run `npm run db:migrate`. The archived migrations in
`drizzle/sqlite` are inactive. Existing SQLite rows are not imported automatically.

Run `npm run storybook` separately to [review the button](http://localhost:6006/?path=/story/controls-button--primary).
Storybook uses the same CSS as the app and runs independently of the database.

Keep the generated route tree in version control. Start regenerates it during development and builds.
Run `npm run lint` to check the project with Oxlint. Pull requests check changed JavaScript and TypeScript files, or the whole project when `.oxlintrc.json` changes.
Run `npm run typecheck`, `npm run build`, and `npm run build-storybook` before handoff.
See [DESIGN.md](DESIGN.md) and [AGENTS.md](AGENTS.md) for project instructions.

The npm overrides select patched esbuild and glob versions for Drizzle Kit and Storybook tooling.
Recheck them when updating those packages.
