# Software Requirements Specification – Ctech Cinema Booking

## 1. Purpose and scope
Ctech Cinema is a multi-branch cinema chain platform that lets customers browse showtimes, pick seats in real time, buy snacks and manage tickets, while staff and administrators monitor revenue, publish movies and manage users.

## 2. Users and roles
| Role | Capabilities |
| :--- | :--- |
| Standard User | Register/login, browse catalog, hold seats, book, view/cancel own bookings, movie reminders |
| Staff | Everything above + analytics dashboard, all bookings, publish movies, upload posters, generate reports |
| Super Admin | Everything above + list users and change roles |

## 3. Functional requirements
| ID | Requirement |
| :--- | :--- |
| FR-1 | Users register and sign in with email/password or Google; passwords are salted+hashed. |
| FR-2 | Sessions use short-lived JWT access tokens and rotating HttpOnly refresh cookies; logout revokes the refresh token. |
| FR-3 | The catalog lists movies, branches, halls and snacks; users filter by branch and hall format. |
| FR-4 | Selecting a seat creates a temporary hold (2 min) broadcast to all clients over WebSockets. |
| FR-5 | A booking atomically locks seats; a seat can never be sold twice for the same showtime. |
| FR-6 | Users view paginated, filterable bookings and cancel confirmed ones, releasing seats. |
| FR-7 | Staff view an analytics dashboard (revenue by branch/movie) and a paginated, multi-filter bookings table. |
| FR-8 | Staff request CSV reports that are generated asynchronously and downloaded when complete. |
| FR-9 | Staff publish movies (optionally uploading a poster stored on Cloudinary); showtimes are created for all halls. |
| FR-10 | Super admins manage user roles; all privileged actions are written to an audit log. |
| FR-11 | Users register interest (reminders) for coming-soon movies. |

## 4. Non-functional requirements
- **Security:** OWASP Top 10 mitigations – parameterized queries, input sanitization, CSP/helmet, strict CORS, rate limiting, secrets only in environment variables, RBAC enforced server-side.
- **Performance:** indexes on frequently filtered columns; server-side pagination (max 50 rows).
- **Accessibility/Responsiveness:** WCAG 2.1 AA targets; layouts at 1440, 768 and 375 px; keyboard-operable dialogs.
- **Availability:** `/api/health` endpoint; HTTPS only in production; automated CI/CD.
- **Maintainability:** TypeScript, modular routers, migrations in version control, ≥15 automated tests.

## 5. Constraints
React SPA, Express API, PostgreSQL, deployed on managed cloud services (Render + Neon).

## 6. Traceability
Requirements map to tests in `tests/` (API: FR-1,2,5,6,7,8,10; frontend: FR-1 validation, route guards; upload validation: FR-9) and to endpoints in `docs/openapi.yaml`.
