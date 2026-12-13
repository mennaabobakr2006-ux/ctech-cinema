# Ctech Cinema Booking

Full-stack cinema reservation and operations platform: React 19 + TypeScript, Express (REST `/api/v1`), WebSockets, PostgreSQL (Neon) with Drizzle ORM, Cloudinary media storage and Firebase Google sign-in.

## Live deployment

| Item | URL |
| :--- | :--- |
| Live app (HTTPS) | **TODO: https://YOUR-APP.onrender.com** |
| Health check | **TODO: https://YOUR-APP.onrender.com/api/health** |
| API docs | `docs/openapi.yaml` (OpenAPI 3) |
| Repository | **TODO: GitHub URL** (instructor added as collaborator) |

> Replace the TODO values after the first deploy (see [Deployment](#deployment)).

## Test credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| Super Admin | `admin@ctech.com` | `Admin@123` |
| Staff | `staff@ctech.com` | `Staff@123` |
| Standard User | `user@ctech.com` | `User@123` |

(These are the values of `SEED_*_PASSWORD` used by the demo seed. Google Sign-In is also available.)

## Features

- **Storefront and seat booking** – filter by branch/format, live seat holds synced over WebSockets, snacks, checkout.
- **Bookings and tickets** – paginated and filterable history, printable ticket, cancellation releases seats.
- **Staff/Admin dashboard** – revenue charts, server-side paginated + multi-filter booking table, role management (super admin only).
- **Three advanced workflows**
  1. **Real-time** seat holds and dashboard updates (WebSockets, `/ws`).
  2. **Background jobs** – asynchronous CSV report generation with job status polling.
  3. **Cloud file storage** – staff upload movie posters; the server validates and signs the upload to Cloudinary.
- **Security** – scrypt salted hashing, JWT access token + rotating HttpOnly refresh cookie, RBAC middleware (3 roles), helmet/CSP, strict CORS allowlist, rate limiting, input sanitization, Drizzle parameterized queries.

## Architecture

![Architecture](docs/diagrams/architecture.png)

![ERD](docs/diagrams/erd.png)

- `src/` React client · `src/server/` Express routers, middleware, realtime · `src/db/` schema, seed · `drizzle/` SQL migrations · `tests/` Vitest (API, security, frontend).
- Single Docker web service serves the built SPA, REST API and WebSocket on one HTTPS origin.

## API (`/api/v1`)

`GET /api/health` · `auth/{register,login,refresh,logout,firebase-sync,me}` · `GET catalog` · `GET seats` · `POST seats/hold` · `bookings` (+ `PATCH :id/cancel`) · `reminders` · `admin/{analytics,movies,uploads,reports,users}`. Full contract: [`docs/openapi.yaml`](docs/openapi.yaml).

## Local development

```bash
cp .env.example .env        # fill DATABASE_URL, JWT_SECRET, SEED_* passwords
npm install
npm run db:migrate          # apply drizzle/ migrations
npm run db:seed             # demo data (or leave AUTO_SEED=true in dev)
npm run dev                 # http://localhost:3000
```

```bash
npm run lint    # tsc --noEmit
npm test        # 36 tests: API integration, security, frontend components
npm run build
```

## Database migrations

Schema lives in `src/db/schema.ts`. After a change run `npm run db:generate`, commit the new files in `drizzle/`, and apply with `npm run db:migrate` (the Docker image runs this on start). Use `db:push` only for throw-away databases.

## CI/CD and deployment

`.github/workflows/ci-cd.yml` runs on every push/PR to `main`: type-check → migrate a Postgres service → tests → build. On push to `main` it then triggers a Render deploy and polls `/api/health`.

One-time setup:
1. Create a Neon database and copy its connection string.
2. On Render: *New → Blueprint* from this repo (`render.yaml`), set `DATABASE_URL`, `APP_URL`, `SEED_*`, optional `CLOUDINARY_*`, and the `VITE_FIREBASE_*` build args if using Google sign-in.
3. Copy the service's **Deploy Hook URL** into the GitHub secret `RENDER_DEPLOY_HOOK_URL`; add `LIVE_URL` as a secret too.
4. If your Neon DB was created earlier with `db:push`, either use a fresh database or baseline it before the first `db:migrate`.

Set `AUTO_SEED=true` for the first boot (or run `npm run db:seed` once) so the demo accounts exist.

## Environment variables

See `.env.example`. Secrets are never committed (`.env*` is git-ignored).
