# Grechka’s Case Study

Lio is a procurement app. Employees create purchase requests manually or from a vendor PDF. Procurement managers review submitted requests and track status changes.

## Quick start with Docker

Install Docker with Compose and start Docker. Run the following commands in the repository root. This option includes Node.js and PostgreSQL.

1. Copy the example configuration once. Keep your existing `.env` if you have one.

   ```sh
   cp -n .env.example .env
   ```

2. Open `.env` and set these values before the first start.

   | Variable | Value |
   | --- | --- |
   | `LIO_DEMO_PASSWORD` | Choose a local password for the four demo accounts. |
   | `BETTER_AUTH_SECRET` | Generate a separate secret with `openssl rand -hex 32`. Keep it stable across restarts. |
   | `OPENAI_API_KEY` | Optional. Leave blank for manual entry, or add a key for PDF intake and group suggestions. |

   Keep the other sample values for local development. Keep `.env` private.

3. Start the app and wait for the health check.

   ```sh
   docker compose up --build -d --wait
   ```

   Compose starts PostgreSQL, applies migrations and seeds demo accounts and 50 commodity groups when a demo password is set.

4. Open [Lio on port 3001](http://localhost:3001) and sign in with the password you chose.

   | Role | Usernames | Access |
   | --- | --- | --- |
   | Employee | `employee1`, `employee2` | Create requests and see their own requests. |
   | Procurement manager | `manager1`, `manager2` | Review the organization's submitted requests, except their own. |

### Try a request

1. Sign in as `employee1` and select **Create request**. Lio immediately saves a private draft. Edits autosave after one second of inactivity. Wait for **Draft saved** before closing the tab.
2. Enter supplier details and add an item. Choose a commodity group manually or use **Suggest group** after entering an item description. For a discount, enter a percentage such as `10%` or a fixed amount such as `25.00`.
3. Select **Submit a request**. Only the author can submit. The same request moves from Draft to Open.
4. Sign in as `manager1` in a private window. Open the request, check its items, discounts and tax, then select **Start review**. Approve or reject the request. PostgreSQL records each status change.

### Restart and troubleshoot

| Task | Command or action |
| --- | --- |
| Apply code or configuration changes | `docker compose up --build -d --wait` |
| Inspect startup failures | `docker compose logs --tail=100 app db` |
| Stop and keep your database | `docker compose down` |
| Port 3001 is busy | Set `LIO_PORT=3010` in `.env`, restart and open [port 3010](http://localhost:3010). |
| Can't sign in | Use the original demo password. Seeding creates missing accounts and preserves existing passwords. If the password was blank at first start, set it and restart. |

## Optional AI intake

With `OPENAI_API_KEY` configured, drop a PDF onto the request form. Analysis starts immediately. Use only documents approved for processing by OpenAI.

- **Supported files** are PDFs with selectable text, up to 5 MB, 10 pages and 50,000 extracted characters. For German offers missing a VAT ID, local OCR checks the first-page letterhead footer and keeps only a labeled German VAT ID. Fully scanned offers still require manual entry.
- **Data handling.** The server masks likely emails and phone numbers, then sends a rebuilt text-only PDF and the buyer organization name through LangChain to OpenAI (`gpt-4.1-mini`). Images and original metadata are excluded. Other personal data may remain. Formatting and unsupported characters can change.
- **Review.** An empty draft fills automatically. On a populated draft, **Apply** replaces the details and preserves notes. **Dismiss** keeps existing entries. Check the supplier, group, items, fees and tax before submitting. The employee's account determines the department.
- **Recovery.** Once analysis starts, you can reopen the draft later. The server stores jobs in `ai_requests`, reclaims interrupted jobs after two minutes and clears masked text on completion or failure. The filename, status and result remain. Upload again after a failure.
- **Without a PDF**, **Suggest group** sends masked item descriptions and the group list. An unclear result leaves the selection unchanged.

The server rounds each discounted line to cents, sums the lines, applies the order discount, then adds or extracts tax. The form supports one tax rate. A difference from the quoted total triggers a warning.

## Develop with Node.js on the host

Use Node.js 24 or later, npm and Docker Compose. Complete steps 1 and 2 of the quick start, then run the following commands instead of starting the full stack.

```sh
npm ci
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Open [Lio on port 3000](http://localhost:3000). PostgreSQL listens on `127.0.0.1:5433`. This workflow uses a separate database volume from the full Docker stack. Keep the password in `DATABASE_URL` consistent with `POSTGRES_PASSWORD`. Stop the dev server with Ctrl+C and the database with `npm run db:down`.

### Checks

Run these commands from the repository root after `npm ci`.

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm run build-storybook
```

The unit tests run offline. Start [Storybook](http://localhost:6006) with `npm run storybook` to try UI states without a database.

Run `LIO_TEST_DB=1 npm run test:db` only with `DATABASE_URL` pointing to a **disposable** migrated database seeded with the four demo accounts. Use the same `LIO_DEMO_PASSWORD` as the seed. The tests write requests and history.

### Schema changes and deployment

Edit `src/server/schema.ts`, run `npm run db:generate`, review the SQL under `drizzle/postgres`, then run `npm run db:migrate`. The SQLite migrations are archived. The first PostgreSQL migration requires pgvector.

The Compose app runs a development server. For deployment, use a stable private `BETTER_AUTH_SECRET`, the public HTTPS origin as `BETTER_AUTH_URL`, and a restricted PostgreSQL role with TLS and backups. Leave `LIO_DEMO_PASSWORD` unset. Apply sign-in rate limits at the reverse proxy. Run migrations once per release with `MIGRATION_DATABASE_URL` if a separate migration role is required.
