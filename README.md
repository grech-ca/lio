# Lio

Sign in with a provisioned username and password. The table lists
your own requests as an employee and your organization's requests as a
procurement manager. Access requires exactly one organization membership.
Better Auth manages HTTP-only session cookies through tRPC. Public sign-up
is disabled. Existing usernames and scrypt passwords survive the migration.
The internal `@lio.invalid` addresses are placeholders for username-only users.
Drizzle connects to PostgreSQL on the server. The first migration enables
pgvector and creates the requests table. No embedding service is required.

## Run the whole app in Docker

With Docker Desktop or Docker Engine and Compose installed, run

```sh
export LIO_DEMO_PASSWORD="$(openssl rand -hex 16)"
docker compose up --build -d --wait
```

Open [Lio](http://localhost:3001). The app waits for PostgreSQL, applies
pending migrations and starts the Vite development server. Compose checks
the session endpoint before reporting the app as healthy. On first startup
use `employee1` or `manager1` and the generated `LIO_DEMO_PASSWORD`. Save
the password for later runs. Seeding never resets an existing password.
Set `BETTER_AUTH_SECRET` to keep sessions across container restarts.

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
# On first setup, fill the empty values in .env with separate random strings
# for BETTER_AUTH_SECRET and LIO_DEMO_PASSWORD (openssl rand -hex 32).
npm run db:up
npm run db:migrate
npm run db:seed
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

Set `BETTER_AUTH_URL` to the public HTTPS origin and supply a stable, private
`BETTER_AUTH_SECRET` generated with `openssl rand -hex 32`. Leave
`LIO_DEMO_PASSWORD` unset. Apply rate limits to sign-in at the reverse proxy
because tRPC calls Better Auth server methods directly.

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

## Procurement data

Run `npm run db:migrate` followed by `npm run db:seed` on the host. The upgrade
preserves any title-only rows in `legacy.requests` with their original IDs. They
are excluded from the active queue because they have no owner or pricing.

The seed inserts seven categories and 50 commodity groups. For local demo data,
set `LIO_DEMO_PASSWORD` in the ignored .env file before seeding. This creates
employee1, employee2, manager1 and manager2 with separate salted scrypt hashes
of that password. Rerunning the seed preserves existing credentials.

Server code calls `submitRequest` with an authenticated membership ID and form
data. Prices use decimal arithmetic. Apply line discounts once per line, round
each line half up to cents, sum, apply the order discount and round again.
Extract included tax or add exclusive tax, rounding tax half up to cents.
The quoted amount is for comparison only. The model assumes a single tax
rate and two decimal places for totals.

PostgreSQL creates the initial Open event. Call `reviewRequest` to append an
event with the expected previous status. The trigger updates the request
atomically and enforces manager, organization and self-review checks.
Open and In Progress can alternate. Both allow rejection with or without a reason.
Only In Progress can close. Closed and Rejected are terminal.

Run `npm test` for pricing and validation. On a disposable database migrated
and seeded with demo accounts, run `LIO_TEST_DB=1 npm run test:db`. This test
inserts permanent example requests and history.
