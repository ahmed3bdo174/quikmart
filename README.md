# QuikMart

QuikMart is a full-stack online store. The storefront is a React single-page
application, the API is an Express service, and PostgreSQL stores catalog,
customer, order, and administration data.

## Features

- Product catalog with search, category filters, product variants, inventory,
  and product images
- Customer accounts, cart, checkout, orders, wishlist, and product reviews
- Coupons, shipping management, customer support, and homepage offers
- Admin-configurable shipping fee, free-shipping threshold, and COD fee
- Stripe online payments with webhook confirmation (mock provider for dev)
- Admin dashboard with permission-based access to catalog, orders, users,
  coupons, and review moderation
- Password recovery by email verification code
- SEO endpoints for `robots.txt` and a database-backed `sitemap.xml`

## Technology

- **Frontend:** React, Vite, React Router, TanStack Query, Tailwind CSS
- **Backend:** Node.js 22, Express, Zod, PostgreSQL
- **Containers:** Docker Compose, Nginx, PostgreSQL 16

## Repository layout

```text
backend/
  database/       PostgreSQL schema, seed data, and SQL migrations
  scripts/        Local administration utilities
  src/modules/    API features (auth, products, orders, payments, etc.)
frontend/
  public/         Static storefront assets
  src/pages/      Storefront and admin pages
  src/features/   Feature-specific UI and data hooks
  nginx.conf      SPA server and API/upload/SEO reverse proxy
docker-compose.yml
```

## Run with Docker Compose

Requirements: Docker Desktop or Docker Engine with the Compose plugin.

1. Copy the example environment files if they do not already exist:

   ```powershell
   Copy-Item .env.example .env
   Copy-Item backend\.env.example backend\.env
   ```

2. Edit the files before starting:

   - In the root `.env`, set a unique `DB_PASSWORD`. Set `SITE_URL` and
     `CLIENT_ORIGINS` to the storefront origin you will use.
   - In `backend/.env`, set `JWT_SECRET` to a random value of at least 32
     characters. Make `DB_NAME`, `DB_USER`, and `DB_PASSWORD` match the root
     `.env` values. Configure SMTP if you need password-recovery emails.
   - Set `ADMIN_WHITELIST_IPS` to the exact IP addresses allowed to use admin
     endpoints. An empty list denies all admin access.

3. Start the stack:

   ```powershell
   docker compose up --build
   ```

   The one-shot `migrate` service applies `backend/database/schema.sql` and
   `backend/database/seed.sql` after PostgreSQL is ready. The seed contains
   development/demo data only; never use it to initialize production data.

4. Open:

   - Storefront: `http://localhost`
   - Backend API: `http://localhost:5000`
   - Backend health: `http://localhost:5000/health`
   - Backend readiness (checks PostgreSQL): `http://localhost:5000/ready`

Stop the services with `docker compose down`. The database and uploaded images
are stored in named volumes and remain after stopping. **Do not use
`docker compose down -v` unless you intend to delete those volumes and their
data.**

## Run locally without Docker

Requirements: Node.js 22, npm, and a running PostgreSQL database.

1. Create a database, then apply the schema, migrations, and development
   seed. Easiest way — the migration runner (works on Windows without psql):

   ```powershell
   cd backend
   npm ci
   npm run db:migrate -- --seed
   ```

   Or with psql directly:

   ```powershell
   createdb -U postgres quikmart
   psql -U postgres -d quikmart -v ON_ERROR_STOP=1 -f backend/database/schema.sql
   for %f in (backend\database\migrations\*.sql) do psql -U postgres -d quikmart -v ON_ERROR_STOP=1 -f %f
   psql -U postgres -d quikmart -v ON_ERROR_STOP=1 -f backend/database/seed.sql
   ```

   `npm run db:migrate` tracks applied files in the `schema_migrations`
   table, so it is safe to re-run — only new migrations are applied.
   Omit `--seed` on existing databases to avoid reloading demo data.

2. Create and configure `backend/.env` from `backend/.env.example`. For local
   development, point `DB_HOST` to `localhost`, set the database name and
   credentials to match PostgreSQL, and set `CLIENT_ORIGINS` to
   `http://localhost:5173`.

3. In a terminal, install dependencies and start the API:

   ```powershell
   Set-Location backend
   npm ci
   npm run dev
   ```

4. In a second terminal, install dependencies and start Vite:

   ```powershell
   Set-Location frontend
   npm ci
   npm run dev
   ```

   The storefront is available at `http://localhost:5173`. Vite proxies `/api`,
   `/uploads`, `robots.txt`, and `sitemap.xml` to the backend on port 5000.

### Production-style local run (faster, single port)

For a production build served locally — also the setup used for port
forwarding/sharing:

```powershell
cd frontend
npm ci
npm run build
npm run preview -- --port 4173 --host 0.0.0.0
```

`vite preview` proxies `/api`, `/uploads`, `robots.txt`, and `sitemap.xml`
to the backend on port 5000 and accepts forwarded/tunnel domains
(`preview.allowedHosts` in `vite.config.js`). Only port **4173** needs to be
exposed; users must log in through the forwarded URL because the auth cookie
is host-bound.

For SEO URLs in a local frontend environment, optionally copy
`frontend/.env.example` to `frontend/.env`. In production, set `VITE_SITE_URL`
to the public storefront origin and set the backend `SITE_URL` to that same
origin.

## Admin access

There are no seeded admin accounts. Admin API access requires both an admin
account with the relevant permission and an IP allowed by
`ADMIN_WHITELIST_IPS`.

To create or promote the chosen admin account, run this from the `backend`
directory after configuring its environment and connecting to the database:

```powershell
npm run admin:setup
```

The script asks for the account details, hides password input, and requires
typing `yes` before writing changes. It also demotes other admin accounts and
replaces admin permission grants, so run it only when that is intended. Keep
secrets out of source control and do not share passwords in chat or logs.

## Configuration and deployment notes

- Root `.env` values are used by Compose for PostgreSQL, CORS, the public site
  URL, and the frontend build. `backend/.env` supplies the API's remaining
  settings. Keep the two files private.
- See `backend/.env.example` for database, cookie, SMTP, payment, and network
  settings. Production mode requires additional secure configuration,
  including HTTPS, a real payment provider, SMTP, and allowed client origins.
- `PAYMENT_PROVIDER=mock` is for development only.
- Uploaded product images are stored under `backend/uploads` and should be
  persisted in production.
- The Compose setup is intended for local development. Review TLS termination,
  proxy trust, CORS origins, secrets, payment configuration, and backups before
  deploying publicly.
- The `migrate` Compose service applies `schema.sql`, every file in
  `backend/database/migrations/`, then `seed.sql`.

## Deploy to Render + Vercel

The repo includes deployment config for a split hosting setup:

- **`render.yaml`** — Render Blueprint: API (Docker) + managed PostgreSQL
- **`frontend/vercel.json`** — Vite SPA config for Vercel

### 1. Push to GitHub, then deploy the backend on Render

1. Render dashboard → **New → Blueprint** → connect the repo.
2. Render creates `quikmart-api` (web service) and `quikmart-db` (Postgres)
   from `render.yaml`.
3. Fill in the `sync: false` env vars in the service's **Environment** tab:
   - `JWT_SECRET` — random 32+ char string
   - `CLIENT_ORIGINS` — your Vercel URL, e.g. `https://quikmart.vercel.app`
   - `SITE_URL` — same Vercel URL
   - `SMTP_*` / `MAIL_FROM` — real SMTP credentials (required in production)
   - `PAYMENT_PROVIDER=stripe`, `PAYMENT_API_KEY`, `PAYMENT_WEBHOOK_SECRET`
   - `ADMIN_WHITELIST_IPS` — your public IP (https://api.ipify.org)
4. After the first deploy, run migrations once via **Render Shell**:

   ```bash
   node scripts/migrate.js --seed   # drop --seed on redeploys
   ```

   (`DATABASE_URL` is injected automatically; `TLS_TERMINATED_EXTERNALLY=true`
   is preset in the blueprint.)

### 2. Deploy the frontend on Vercel

1. Vercel → **Add New → Project** → import the repo.
2. Set **Root Directory** to `frontend`.
3. Add environment variables (Project → Settings → Environment Variables):
   - `VITE_API_URL` = `https://<your-render-app>.onrender.com/api`
   - `VITE_API_ORIGIN` = `https://<your-render-app>.onrender.com`
   - `VITE_SITE_URL` = `https://<your-app>.vercel.app`
4. Deploy. Vercel builds the Vite app and serves the SPA via `vercel.json`.

### 3. Wire Stripe webhook

In Stripe Dashboard → Developers → Webhooks, add
`https://<your-render-app>.onrender.com/api/payments/webhook` for
`checkout.session.completed`, and set `PAYMENT_WEBHOOK_SECRET` on Render.

### Known platform limits

- Render free tier sleeps after ~15 min idle (cold start ~30 s) and has **no
  persistent disk** — admin-uploaded images are lost on redeploy. Seeded
  external images are unaffected; use a disk (paid) or external storage for
  uploads.
- Cookies use `SameSite=None; Secure` across the Vercel/Render domains —
  already configured via `COOKIE_SAME_SITE=none` in the blueprint.

## Validation

From `frontend/`:

```powershell
npm run lint
npx vitest run
npm run build
```

The backend currently has no test script. Check API liveness/readiness with
`/health` and `/ready`.
