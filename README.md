# QueueLab API

![Node.js](https://img.shields.io/badge/Node.js-18+-339933)
![Express](https://img.shields.io/badge/Express-4-000000)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101)

Backend for **QueueLab** — a REST API + Socket.IO server for a lab-assignment queue system: JWT authentication, user/group/session management, per-chapter queueing, calling queues, grading, and realtime updates to the frontend.

> **This repository contains the backend only** — the UI lives in [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web).
>
> Primary branch: `main` — the history was rewritten on 2026-12-25 (removed `node_modules` + redacted seed data; see "Development history" below).

## How it works

1. A user sends `identifier` (student ID or email) + `password` to `POST /api/auth/login` → receives a JWT valid for 7 days.
2. Every request that requires login includes `Authorization: Bearer <token>`.
3. A TA (`ADMIN` role) creates a **Session** → a student (`STUDENT` role) queues for a chapter → receives a `queueNumber`.
4. A TA calls the next queue, gives a grade (0–10 + feedback), recalls the queue (`uncall`), cancels it, or marks it done.
5. Most changes are broadcast through Socket.IO; open pages then refetch data from the API.
6. Data is stored in PostgreSQL through Prisma (`users`, `sessions`, `queue_entries`, `scores`).

## Features

- **Auth:** sign in with a student ID or email, verify passwords with bcrypt, issue a JWT (7 days), `GET /auth/me`.
- **Users & groups:** list users, create users, bulk import, edit/delete users, list groups, list students in a group, per-student scores, edit profile with `PATCH /users/:id`.
- **Sessions:** create/list/get/delete sessions, view open sessions, close a session (still-active queues become `CANCELLED`).
- **Queue:** join a queue, view your own queues, view all queues in a session, call/recall/done/cancel/delete a queue; queue numbers are issued automatically per session.
- **Scores:** grade directly, grade from a queue and mark it `DONE` atomically, view your own or another student's scores, update/delete scores; scores are clamped to 0–10.
- **Realtime:** broadcast Socket.IO events when a session, queue, or score changes.

## Tech stack

| Area | Technology |
| --- | --- |
| Runtime | Node.js 18+ (ES Modules, `"type": "module"`) |
| HTTP | Express 4 |
| Database | PostgreSQL via Prisma 7 (`@prisma/client`, `@prisma/adapter-pg`, `pg`) |
| Auth | `jsonwebtoken`, `bcryptjs` |
| Realtime | Socket.IO 4 on the same HTTP server |
| Dev | `nodemon` |
| Mail | `nodemailer` (legacy helper, not called by the current code) |

## Getting started

### Prerequisites

- **Node.js 18+** and npm
- **PostgreSQL** — local or a free Supabase project both work
- (When using the UI) [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web) running at `http://localhost:5173`

### Steps

```bash
git clone https://github.com/pp-2005/QueueLab-API.git
cd QueueLab-API
npm install

# Create .env from .env.example
cp .env.example .env        # PowerShell: Copy-Item .env.example .env

# Edit DATABASE_URL, JWT_SECRET, and CLIENT_URL in .env first
npm run db:push             # create tables from prisma/schema.prisma
npm run db:seed             # create ADMIN from SEED_ADMIN_* in .env (skipped if unset)
npm run dev                 # nodemon index.js
```

- Server: <http://localhost:4000>
- Health check: <http://localhost:4000/api/health> → `{ "ok": true }`
- See [SETUP.md](SETUP.md) for the earlier setup details.
- Run alongside the frontend: `cd QueueLab-Web && npm run dev` → open <http://localhost:5173>

> **Seed note:** `prisma/seed.js` no longer embeds a password — set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (at least 8 characters) in `.env` first. If they are not set, seeding is skipped; re-running the seed does not modify existing accounts.

### Environment variables

| Variable | Required | Default / example | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | `postgresql://USER:PASSWORD@HOST:5432/queuelab` | PostgreSQL connection string — used by `prisma.config.ts`, `utils/prisma.js`, `prisma/seed.js` |
| `JWT_SECRET` | Yes | a long random string (e.g. 32+ characters) | Signs/verifies JWTs (`routes/auth.js`, `middleware/auth.js`) |
| `PORT` | No | `4000` | Port of the HTTP + Socket.IO server |
| `CLIENT_URL` | Recommended | `http://localhost:5173` | Frontend origin — used as the CORS origin for both Express and Socket.IO |
| `MAIL_USER` | No | — | Legacy nodemailer helper (not called) |
| `MAIL_PASS` | No | — | Legacy nodemailer helper (not called) |
| `MAIL_FROM` | No | — | Legacy nodemailer helper (not called) |
| `SEED_ADMIN_EMAIL` | No (required to run the seed) | — | Email of the ADMIN that `prisma/seed.js` will create |
| `SEED_ADMIN_PASSWORD` | No (required to run the seed) | — | ADMIN password (at least 8 characters) — never use a real value in a committed file |
| `SEED_ADMIN_NAME` | No | `Admin` | Display name of the ADMIN |
| `SEED_ADMIN_STUDENT_ID` | No | `admin` | User identifier (`studentId`) of the ADMIN — must be unique |

- `.env` is listed in `.gitignore` — **never commit it**; `.env.example` only contains placeholders.
- `CLIENT_URL` must match the web app's actual origin (no path such as `/` or `/api`), otherwise CORS will fail.
- If `CLIENT_URL` is unset, the code falls back to `http://localhost:5173`.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | `nodemon index.js` — restart when files change |
| `npm start` | `node index.js` — run directly |
| `npm run build` | `chmod +x node_modules/.bin/prisma && node_modules/.bin/prisma generate && node_modules/.bin/prisma migrate deploy` |
| `npm run db:push` | `prisma db push` — sync the schema to the database (for development) |
| `npm run db:seed` | `node prisma/seed.js` — create an ADMIN from the `SEED_ADMIN_*` environment variables (skipped if unset) |
| `npm run db:studio` | `prisma studio` — open the data browser UI |

> `npm run build` is written for Linux/POSIX (`chmod`); on Windows, run `npx prisma generate` and `npx prisma migrate deploy` instead.

### Deployment (summary)

1. Set `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL` (the production frontend origin), and `PORT` (if required by the host).
2. Build: `npm run build` (generate the client + `prisma migrate deploy`); start: `npm start`.
3. The host must support WebSocket for Socket.IO.
4. Set `VITE_API_URL` / `VITE_SOCKET_URL` in [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web) to point at this API's URL.

## Project structure

```text
QueueLab-API/
├─ index.js                 # Express app + HTTP server + Socket.IO + mount routes
├─ middleware/
│  └─ auth.js               # requireAuth (JWT), requireAdmin
├─ routes/
│  ├─ auth.js               # POST /login, GET /me
│  ├─ users.js              # users, groups, bulk, scores by student
│  ├─ sessions.js           # sessions: create/list/open/get/close/delete
│  ├─ queues.js             # queue: join/my/by session/call/uncall/done/cancel/delete
│  └─ scores.js             # scores: direct/from-queue/my/by student/update/delete
├─ utils/
│  ├─ prisma.js             # PrismaClient + PrismaPg adapter
│  ├─ mail.js               # legacy email helper (not imported anywhere)
│  └─ date.js               # legacy date helper (not imported anywhere)
├─ prisma/
│  ├─ schema.prisma         # models: User, Session, QueueEntry, Score + enums
│  ├─ seed.js               # seed ADMIN from SEED_ADMIN_* (no password in the file)
│  └─ migrations/           # 20260513195051_init/migration.sql
├─ prisma.config.ts         # Prisma 7 config (schema, datasource, seed)
├─ package.json
├─ .env.example
├─ SETUP.md
└─ README.md
```

## REST API

- Base URL: `http://localhost:4000/api` (every path below is relative to `/api`).
- Send the token as `Authorization: Bearer <token>` (payload: `id`, `role`, `name`, `studentId`; valid for 7 days).
- Access: `login` = valid token required (`requireAuth`) · `ADMIN` = token + `role === 'ADMIN'` (`requireAdmin`) · `public` = no token needed.
- Errors are generally JSON `{ "message": "..." }` (messages are in Thai) with status `400 / 401 / 403 / 404 / 409 / 500`.

### Auth

| Method | Endpoint | Access | Details |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | public | body `{ identifier, password }`; `identifier` is a student ID or email; on success returns `{ token, user }` |
| `GET` | `/auth/me` | login | returns the current user from the Bearer token: `{ id, name, studentId, email, role }` |

### Users

| Method | Endpoint | Access | Details |
| --- | --- | --- | --- |
| `GET` | `/users` | ADMIN | all users (never returns `password`), ordered by `createdAt` desc |
| `POST` | `/users` | ADMIN | body `{ studentId, name, email, password, role?, group? }` — `role` can be `ADMIN` if supplied; the password is hashed with bcrypt |
| `POST` | `/users/bulk` | ADMIN | body `{ users: BulkUserRow[] }` — creates new `STUDENT` accounts one at a time; returns `{ created, results, errors }`; if `password` is omitted, `studentId` becomes the initial password |
| `PATCH` | `/users/:id` | login | an `ADMIN` can edit any user (`name`, `email`, `role`, `isActive`, `password`, `group`; not `studentId`) · regular users can edit only their own account and only `name`/`email`/`password` — sending `role`/`isActive`/`group` returns `403` |
| `DELETE` | `/users/:id` | ADMIN | delete a user; deleting yourself is not allowed (`400`) |
| `GET` | `/users/groups` | ADMIN | distinct group values of `STUDENT` accounts where `isActive` is true |
| `GET` | `/users/group/:group` | ADMIN | `STUDENT` accounts that are `isActive` in that group, ordered by `studentId` |
| `GET` | `/users/:studentId/scores` | ADMIN | a student's scores — **the path parameter is the actual `studentId`** (e.g. `65010001`) |

### Sessions

| Method | Endpoint | Access | Details |
| --- | --- | --- | --- |
| `POST` | `/sessions` | ADMIN | create a new session (`isOpen: true`) → emit `session:opened` |
| `GET` | `/sessions` | ADMIN | all sessions, ordered by `createdAt` desc, with `queue` and `openedBy` |
| `GET` | `/sessions/open` | login | the most recent open session (or `null`) — used by StudentDashboard |
| `GET` | `/sessions/:id` | login | one session with `queue`, `user`, `calledBy`, `score` — `ADMIN` can view any session; `STUDENT` can view only an open session (closed returns `403`) |
| `PATCH` | `/sessions/:id/close` | ADMIN | queues in `WAITING`/`CALLED` → `CANCELLED`, then `isOpen: false` → emit `session:closed` |
| `DELETE` | `/sessions/:id` | ADMIN | delete a session (queue entries are removed via `onDelete: Cascade`) — no event |

### Queue

| Method | Endpoint | Access | Details |
| --- | --- | --- | --- |
| `POST` | `/queue` | login | body `{ sessionId, chapter }` → creates a `WAITING` entry with the next `queueNumber`; `404` if session not found, `409` if the session is closed or the user already has a pending queue for the same chapter; emit `queue:created` |
| `GET` | `/queue/my` | login | the caller's own queues in `WAITING`/`CALLED` only, ordered by `createdAt` desc |
| `GET` | `/queue/session/:sessionId` | ADMIN | all queues in a session, ordered by `queueNumber` asc |
| `PATCH` | `/queue/:id/call` | ADMIN | `WAITING` → `CALLED`, records `calledAt`/`calledById`; returns `400` if the caller already has a `CALLED` queue pending in that session; `409` if the queue is not `WAITING`; emit `queue:statusChanged` |
| `PATCH` | `/queue/:id/uncall` | ADMIN | `CALLED` → `WAITING`, `calledAt: null` (queue number stays the same); `409` if not `CALLED`; emit `queue:statusChanged` |
| `PATCH` | `/queue/:id/done` | ADMIN | sets `DONE` + `doneAt` without creating a score; emit `queue:statusChanged` |
| `PATCH` | `/queue/:id/cancel` | login (owner/ADMIN) | sets `CANCELLED`; `403` if the caller is neither the owner nor an ADMIN; emit `queue:statusChanged` |
| `DELETE` | `/queue/:id` | ADMIN | delete the queue from the database; emit `queue:deleted` |

### Scores

| Method | Endpoint | Access | Details |
| --- | --- | --- | --- |
| `POST` | `/scores` | ADMIN | body `{ studentId, chapter, score, feedback? }` — `studentId` is **`User.id`**; clamped to 0–10; if this student already has a score for this chapter, it is updated; emit `score:issued` |
| `POST` | `/scores/from-queue/:queueId` | ADMIN | body `{ score, feedback? }` — creates/updates the `Score` for that queue and marks the queue `DONE` in the same transaction; emit `queue:statusChanged` (room) + `score:issued`; returns the `Score` |
| `GET` | `/scores/my` | login | the caller's own scores, ordered by `gradedAt` desc |
| `GET` | `/scores/student/:studentId` | ADMIN | a student's scores — **the path parameter is `User.id`** (not the student ID) |
| `PATCH` | `/scores/:id` | ADMIN | update `score` (clamped to 0–10) and/or `feedback`; emit `score:issued` |
| `DELETE` | `/scores/:id` | ADMIN | delete a score — no event |

### Health

| Method | Endpoint | Access | Details |
| --- | --- | --- | --- |
| `GET` | `/health` | public | `{ "ok": true }` — can be used to check that the server is running |

## Socket.IO

- The server uses the same HTTP server as Express (`index.js`); CORS origin = `CLIENT_URL`.
- A client connects to the API origin and emits `join:session` to enter room `session:<sessionId>`.
- **Socket.IO connections are not authenticated** — anyone who can connect can join any room (see Caveats).
- There is no server handler for `leave:session`; the client simply leaves the room when it disconnects.

**Client → Server**

| Event | Payload | Effect |
| --- | --- | --- |
| `join:session` | `sessionId` (string) | joins room `session:<sessionId>` — receives queue events for that session |

**Server → Client**

| Event | Sent to | Payload | Trigger |
| --- | --- | --- | --- |
| `session:opened` | all clients | `session` | `POST /api/sessions` |
| `session:closed` | all clients | `session` (with queues) | `PATCH /api/sessions/:id/close` |
| `queue:created` | room `session:<id>` | `{ sessionId, queue }` | `POST /api/queue` |
| `queue:statusChanged` | room `session:<id>` | `{ sessionId, queue }` | `call`, `uncall`, `done`, `cancel`, `POST /scores/from-queue/:queueId` |
| `queue:deleted` | room `session:<id>` | `{ sessionId, queueId }` | `DELETE /api/queue/:id` |
| `score:issued` | all clients | `{ studentId, score }` | `POST /api/scores`, `POST /api/scores/from-queue/:queueId`, `PATCH /api/scores/:id` |

> **Not emitted yet:** `session:updated`, `session:deleted` (the frontend listens for them, but the backend does not send them) · `DELETE /sessions/:id` and `DELETE /scores/:id` have no event.

## Data model

```mermaid
erDiagram
    USER ||--o{ QUEUE_ENTRY : "queues (userId)"
    USER ||--o{ QUEUE_ENTRY : "calledQueues (calledById)"
    USER ||--o{ SESSION : "openedSessions (openedById)"
    USER ||--o{ SCORE : "receivedScores (studentId)"
    USER ||--o{ SCORE : "givenScores (gradedById)"
    SESSION ||--o{ QUEUE_ENTRY : "queue (sessionId)"
    QUEUE_ENTRY |o--o| SCORE : "score (queueEntryId)"
```

| Model → table | Key fields | Constraints / relationships |
| --- | --- | --- |
| `User` → `users` | `id` (cuid), `studentId`, `name`, `email`, `password` (bcrypt hash), `role` (`ADMIN`/`STUDENT`, default `STUDENT`), `group?`, `isActive` (default `true`), `createdAt`, `updatedAt` | `studentId` unique, `email` unique |
| `Session` → `sessions` | `id`, `isOpen` (default `true`), `openedById`, `createdAt`, `updatedAt` | `openedBy` → `User`; has `queue[]` |
| `QueueEntry` → `queue_entries` | `id`, `sessionId`, `userId`, `chapter` (Int), `queueNumber` (Int), `status` (default `WAITING`), `calledAt?`, `doneAt?`, `createdAt`, `calledById?` | unique `(sessionId, queueNumber)`; `session` onDelete Cascade; `score?` is one-to-one |
| `Score` → `scores` | `id`, `studentId`, `gradedById`, `chapter`, `score` (Int), `maxScore` (default 10), `feedback?`, `queueEntryId?` (unique), `gradedAt`, `updatedAt` | `student` → `User`, `gradedBy` → `User`; `queueEntry` → `QueueEntry` |

Enums: `Role = ADMIN | STUDENT` · `QueueStatus = WAITING | CALLED | DONE | CANCELLED` (database column names are snake_case via `@map` / `@@map`).

## Rules enforced by the server

- **Queue numbers:** `queueNumber = max + 1` per session (calculated in a transaction), with a unique `(sessionId, queueNumber)` constraint to prevent duplicates.
- **Duplicate queueing:** rejected when a `WAITING`/`CALLED` queue already exists for the same (`sessionId`, `userId`, `chapter`) — a user may queue for different chapters in the same session (the frontend is what actually limits a user to one queue).
- **Calling a queue:** runs in `prisma.$transaction` — the queue must be `WAITING`, and one TA can have at most one `CALLED` queue in that session at a time.
- **Closing a session:** `WAITING`/`CALLED` queues become `CANCELLED`; there is no endpoint to reopen an existing session.
- **Grading:** the score is clamped to 0–10; `from-queue` writes the `Score` and marks the queue `DONE` in the same transaction.
- **No server-side deadline checks:** checking deadlines and "one chapter queue at a time" are frontend logic only.
- **JWT:** valid for 7 days; no refresh token or revocation; a user must have `isActive: true` to log in.

## Recent security fixes (2026-12-25)

- Removed the hard-coded ADMIN password from `prisma/seed.js` — seeding reads `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`, and `SEED_ADMIN_STUDENT_ID`, with no default password; `SETUP.md` no longer shows default accounts or passwords.
- `PATCH /api/users/:id` — added authorization checks: regular users can only modify their own account and only `name`/`email`/`password`; modifying `role`/`isActive`/`group` requires `ADMIN`.
- `GET /api/sessions/:id` — `STUDENT` can only view open sessions; a closed session returns `403` (ADMIN can still view every session).
- Removed `error`/`stack` leakage from the `POST /api/sessions` response and removed debug `console.log` calls (`routes/sessions.js`, `utils/prisma.js`).
- Untracked `node_modules/` (`git rm -r --cached node_modules`) and added `.gitignore` entries for `node_modules/`, `.env`, `.env.*`, `!.env.example` — the files remain on disk and `.env` was never tracked.
- **History rewrite:** removed `node_modules/` from every commit and redacted old passwords/account data in every version of `prisma/seed.js` — every commit hash changed, and 3 commits that only changed `node_modules` were pruned (see "Development history" below).

> These fixes are published on `main` and `dev`; the previous history was replaced with the rewritten history.

## Caveats and next steps

- **Credentials from the original seed:** the current history is redacted, but the old history was once public. Change the passwords of any ADMIN and sample accounts that were seeded into a real database (if ever used) and review access logs — rewriting history is not a substitute for rotating passwords, and GitHub may temporarily retain old objects after a force push.
- **`node_modules`:** it is no longer tracked in the current history (`.git` is about 0.16 MB) — after cloning, run `npm install` as shown above.
- **Socket.IO has no auth:** any client can connect and `join:session` for any session id (not fixed yet).
- **`POST /api/users/bulk`:** if `password` is omitted, `studentId` is used as the initial password (easily guessed), and the endpoint is create-only — enforce a stronger password policy.
- **Frontend mismatches:** `POST /users/bulk` returns `{ created, results, errors }` with no `updated` (the UI displays `updated`); `GET /queue/my` returns only `WAITING`/`CALLED` (the UI has handling for `CANCELLED` that never receives data); `session:updated`/`session:deleted` are not emitted.
- **Still missing:** automated tests, a validation layer (e.g. zod), rate limiting, and structured logging/monitoring; there is no refresh token or revocation (JWTs last 7 days).
- **Legacy code:** `utils/mail.js` and `utils/date.js` are not imported anywhere in the current code (they belong to the earlier booking model).

## Development history (from `git log`)

After the 2026-12-25 history rewrite, `main` has 34 commits from 5–21 May 2026 + commits dated 25 December 2026 — main developers: pp-2005 and Pitchaa.

| Period | Example commits | Summary |
| --- | --- | --- |
| 5 May 2026 | `c9216fc` … `8ecb1c5` | Started the project with Express + Prisma + PostgreSQL, `middleware/auth.js`, auth/booking/session/user routes, `prisma/seed.js`, `.env.example`, and `SETUP.md`; added `chapter`/`feedback` to bookings |
| 6 May 2026 | `fdbae81`, `011c99d` | Added a temporary admin setup route + realtime notifications; added booking skipping |
| 13 May 2026 | `61452be` … `0bbe441`, merge `6f6bde7` | **New schema:** `queue_entries` + `scores`; removed `routes/bookings.js`, added `routes/queues.js` and `routes/scores.js`, updated sessions/users, seeded 6 ADMIN accounts, removed the admin setup route; merged `dev` into `main` |
| 14 May 2026 | `6cd5fab` … `cefd41d` | Adjusted seed/migration config and the build script; commit `cefd41d` removed `requireAdmin` from `PATCH /users/:id` |
| 15 May 2026 | `e6ce15b`, `2d6107e` | Closing a session cancels WAITING/CALLED queues + added logging |
| 21 May 2026 | `799cb5d` … `2e795af` | Refactored Prisma client initialization, improved error handling on the close route, added debug logging, fixed the close route to use `queueEntry` |
| 25 Dec 2026 | `0b9ead9` and the following docs commits | New README, security hardening, history rewrite |

- After the rewrite: `main` = `0b9ead9` + documentation commits; `dev` = `0bbe441` (rewritten), merged into `main` via `6f6bde7`.
- **History rewrite (2026-12-25):** removed `node_modules` from every commit and redacted passwords/account data in every version of `prisma/seed.js` — every commit hash changed; 3 original commits that only changed `node_modules` became empty and were pruned (leaving 34 commits from May, down from 37).
- The core idea of the 13 May commits was moving from booking → queue + score (`8549daa feat: add queue management routes...`, `f998d46 feat: implement scores management routes...`).

## Frontend integration

- Frontend: [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web) — set `VITE_API_URL` and `VITE_SOCKET_URL` to this API's origin; set `CLIENT_URL` on the API to the web app's origin.
- The frontend calls most of the API endpoints in the tables above (`services/api.ts`); see the frontend README for routing and socket event details.
- **Parameter gotcha:** `GET /users/:studentId/scores` takes the actual `studentId`, whereas `GET /scores/student/:studentId` and `studentId` in the `POST /scores` body are `User.id` (cuid).
- The Vite dev proxy forwards `/api` and `/socket.io` (including WebSocket) from `http://localhost:5173` → `http://localhost:4000`.

---

This README was compiled from the code and `git log` after the 2026-12-25 history rewrite · Publication status updated 29 Dec 2026 · English translation 29 Dec 2026
