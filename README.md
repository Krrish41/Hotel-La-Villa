# Hotel La Villa

A full-stack hotel booking and management system built with React, Node.js, Express and MySQL.

**Live demo:** https://krrish41.github.io/Hotel-La-Villa/

> **The hosted site runs in DEMO MODE.** GitHub Pages can only serve static files, so there is no server or
> database behind it. In demo mode the app serves the same API endpoints *inside your browser* and keeps all
> data (bookings, feedback, admin edits) in your browser's `localStorage`, seeded with sample bookings so the
> admin dashboard has something to show. A small banner ("Demo mode: data is stored in your browser") is
> shown on every page. Demo admin credentials are displayed on the `/login` page.
> The real Express + MySQL server runs locally or in Docker only (see below).

Guests can browse rooms, search by stay dates, add amenities, book and leave feedback. A manager logs in to a
protected dashboard to monitor weekly sales, room availability, amenity revenue and guest feedback, and to
search, edit, delete and export bookings.

## Repository layout

| Path | What it is |
| --- | --- |
| `src/` | React 18 frontend (Create React App) |
| `src/api.js` | The single API client. Uses `REACT_APP_API_URL` if set, otherwise demo mode |
| `src/demoServer.js` | In-browser implementation of the API used in demo mode |
| `backend/` | Express 5 + MySQL API (`app.js`, `pricing.js`, `config.js`, `store.mysql.js`, `index.js`) |
| `backend/schema.sql` | MySQL schema (database, `bookings`, `feedback`) |
| `backend/test/` | API tests (`node:test`, no extra dependencies) |
| `docker-compose.yml` | MySQL 8.4 (+ optional API container) |
| `.github/workflows/deploy.yml` | CI: build, test, deploy the frontend to GitHub Pages |

## Run it locally with the real backend

Prerequisites: Node.js 20+, Docker (for MySQL) or any MySQL 8 server.

```bash
# 1. configuration (never commit the real .env files)
cp .env.example .env                 # used by docker compose
cp backend/.env.example backend/.env # used by `npm start` in backend/
#    edit both: DB password, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD

# 2. database (schema.sql is applied automatically on first start)
docker compose up -d db
#    without Docker: mysql -u root -p < backend/schema.sql

# 3. API on http://localhost:5000
cd backend
npm ci
npm start

# 4. frontend on http://localhost:3000 (new terminal, repo root)
npm ci
REACT_APP_API_URL=http://localhost:5000 npm start      # PowerShell: $env:REACT_APP_API_URL="http://localhost:5000"; npm start
```

Or run MySQL and the API together: `docker compose --profile api up -d --build`.

If `REACT_APP_API_URL` is **not** set the frontend starts in demo mode (no backend needed), which is also what
`npm start` / `npm run build` do by default.

### Backend environment variables (`backend/.env.example`)

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (default 5000) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` | MySQL connection |
| `JWT_SECRET` | Secret used to sign admin tokens (1 hour expiry) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The single admin account |
| `CORS_ORIGIN` | Comma-separated allowed origins. Unset: all origins in development, none in production |
| `NODE_ENV` | With `production`, the server refuses to start without `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`. Outside production, clearly-labelled insecure dev defaults are used and a warning is printed |

### Tests

```bash
cd backend && npm test        # 27 API tests, in-memory store, no MySQL needed
TEST_STORE=mysql TEST_ALLOW_WIPE=1 npm test   # same suite against MySQL from DB_* env (WIPES bookings + feedback)
```

## API

| Method | Endpoint | Purpose | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Liveness + database check | No |
| `POST` | `/api/bookings` | Create a booking (price computed on the server) | No |
| `POST` | `/api/feedback` | Submit guest feedback | No |
| `POST` | `/api/admin-login` | Log in as admin, receive a JWT | No |
| `GET` | `/api/admin/bookings` | Search / list bookings | Admin |
| `PUT` | `/api/admin/bookings/:id` | Update a booking | Admin |
| `DELETE` | `/api/admin/bookings/:id` | Delete a booking | Admin |
| `GET` | `/api/admin/stats` | Weekly sales and room/staff availability | Admin |
| `GET` | `/api/admin/feedback` | Guest feedback | Admin |
| `GET` | `/api/admin/amenities/stats` | Amenity revenue totals | Admin |
| `GET` | `/api/admin/amenities/bookings` | Bookings that include one amenity | Admin |

Business rules enforced by the server (`backend/pricing.js`):

- Price = `nights x nightly rate + amenities` (Single 3,000, Double 5,000, Twin 7,000, Four Bed Suite 12,000 INR per night;
  Spa 1,500, Gym 800, Breakfast 900, Airport Transfer 2,000 INR per stay). `totalPrice` sent by the client is ignored.
- Dates must be `YYYY-MM-DD`, check-out after check-in, at most 60 nights, not in the past.
- A booking is rejected with `409` when the room type is sold out for the overlapping dates
  (capacity: 50 Single, 20 Twin, 20 Double, 10 Four Bed Suite).
- The legacy room name `Twin Bed Delux` (sent by the Twin room page) is stored as `Twin Bed`.
- Admin routes require a valid JWT **and** `role: admin`.

## Frontend notes

- Routing uses **`HashRouter`** (`src/index.js`). This is required for GitHub Pages, which cannot rewrite
  deep links to `index.html`, so URLs look like `/Hotel-La-Villa/#/booking`.
- `homepage` in `package.json` is `https://krrish41.github.io/Hotel-La-Villa`.
- Admin sessions are kept in `localStorage` until the 1-hour token expires or the admin logs out (they are no
  longer cleared when the tab is hidden).
- Charts use Google Charts, loaded at runtime from `gstatic.com`.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main`: backend tests, frontend build, then deploy with
`actions/deploy-pages`. In the repository settings, **Pages > Build and deployment > Source** must be set to
**GitHub Actions**. The deployed build has no `REACT_APP_API_URL`, so it is the demo-mode build. To point a
hosted frontend at a real API instead, set `REACT_APP_API_URL` at build time and set `CORS_ORIGIN` on the API.

## Security notes

- Secrets are read from the environment; `.env` and `node_modules` are git-ignored.
- **A previous version of this repository committed `backend/.env` (database credentials and a JWT secret).
  Those values remain in git history. Treat them as compromised: rotate the database password and the JWT
  secret.**
- There is no login rate limiting and only a single configured admin account (no user table).
