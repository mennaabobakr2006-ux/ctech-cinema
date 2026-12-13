# Ctech Cinema Booking

A full-stack cinema ticket reservation and management app built with React 19, TypeScript, Express, WebSockets (`ws`), PostgreSQL (Cloud SQL), Drizzle ORM, and Firebase Authentication.

## Features

- **Storefront & Seat Booking**: Browse movies currently in theaters or coming soon, filter by branch (Cairo, Alexandria, Giza) and hall format (Standard or Premiere VIP), pick live seats with real-time hold synchronization, and add snacks before checkout.
- **Bookings & Digital Tickets**: View printable booking receipts with confirmation codes, filter reservations by branch or status, and cancel confirmed tickets to automatically release seats.
- **Staff & Admin Dashboard**: View revenue by branch and movie, filter all guest reservations, publish new movies across all halls, generate downloadable CSV reports in the background, and manage user roles.

## Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Super Admin | `admin@ctech.com` | `Admin@123` |
| Staff | `staff@ctech.com` | `Staff@123` |
| Standard User | `user@ctech.com` | `User@123` |

Google Sign-In is also enabled via Firebase Authentication.

## Architecture Overview

- **Client (`src/`)**: React 19 SPA using `react-router-dom` (`/`, `/login`, `/bookings`, `/dashboard`), in-memory access tokens paired with `HttpOnly` refresh cookies, and a WebSocket hook (`useCinemaSocket`) for live seat locks and dashboard updates.
- **Server (`server.ts`, `src/server/`)**: Modular Express routers (`auth`, `catalog`, `bookings`, `admin`) with CORS, rate limiting, `scrypt` password hashing, XSS input sanitization, and transactional seat locking (`uq_showtime_seat_lock`).
- **Database (`src/db/`)**: 13 normalized PostgreSQL tables managed with Drizzle ORM (`users`, `branches`, `halls`, `movies`, `showtimes`, `seats`, `bookings`, `booking_seats`, `snacks`, `booking_snacks`, `reminders`, `report_jobs`, `audit_logs`).

## API Endpoints (`/api/v1`)

- `GET /api/health` — Service health check
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/firebase-sync`
- `GET /api/v1/catalog`, `GET /api/v1/seats`, `POST /api/v1/seats/hold`
- `GET /api/v1/bookings`, `POST /api/v1/bookings`, `PATCH /api/v1/bookings/:id/cancel`
- `GET /api/v1/reminders`, `POST /api/v1/reminders`
- `GET /api/v1/admin/analytics`, `POST /api/v1/admin/movies`, `POST /api/v1/admin/reports`, `GET /api/v1/admin/reports`, `GET /api/v1/admin/reports/:id/download`
- `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id/role`

## Running & Testing Locally

```bash
npm install
npm run lint     # TypeScript type-checking
npm test         # Vitest + Supertest suite (20 tests)
npm run build    # Production Vite build
npm run dev      # Start Express + WebSocket + Vite dev server on port 3000
```

## Database migrations

The database schema is defined in `src/db/schema.ts`. Create a migration after changing the schema:

```bash
npm run db:generate
```

Apply generated migrations to the configured PostgreSQL database:

```bash
npm run db:migrate
```

Generated migration files are stored in `drizzle/` and should be committed to Git. For disposable local/test databases only, `npm run db:push` synchronizes the schema directly without creating migration history; do not use it as a replacement for reviewed production migrations.
Set `SQL_SSL=true` when connecting to a PostgreSQL service that requires TLS. Keep `.env` out of version control and configure production secrets in the hosting provider.

## Continuous integration

GitHub Actions runs TypeScript checks, the production frontend build, and the complete Vitest suite (`npm test`) for pushes and pull requests targeting `main`.
