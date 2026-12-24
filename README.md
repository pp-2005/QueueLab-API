# QueueLab API

![Node.js](https://img.shields.io/badge/Node.js-18+-339933)
![Express](https://img.shields.io/badge/Express-4-000000)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101)

Backend ของ **QueueLab** — REST API + Socket.IO server สำหรับระบบจองคิวตรวจงานแล็บ: ล็อกอินด้วย JWT, จัดการผู้ใช้/กลุ่ม/เซสชัน, ต่อคิวรายบท, เรียกคิว, ให้คะแนน และส่งอัปเดตแบบเรียลไทม์ให้ frontend

> **Repo นี้เป็นเฉพาะ backend** — UI อยู่ใน [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web)
>
> branch หลัก: `main` — history ถูก rewrite เมื่อ 2026-12-25 (ลบ `node_modules` + redact ข้อมูลใน seed; ดู “ประวัติการพัฒนา” ด้านล่าง)

## ภาพรวมการทำงาน

1. ผู้ใช้ส่ง `identifier` (รหัสนักศึกษา หรืออีเมล) + `password` ไปที่ `POST /api/auth/login` → ได้ JWT อายุ 7 วัน
2. ทุก request ที่ต้องล็อกอินแนบ `Authorization: Bearer <token>`
3. TA (role `ADMIN`) สร้าง **Session** → นักศึกษา (`STUDENT`) ต่อคิวรายบท → ได้ `queueNumber`
4. TA เรียกคิว, ให้คะแนน (0–10 + feedback), คืนคิว (`uncall`), ยกเลิก หรือจบคิว
5. การเปลี่ยนแปลงส่วนใหญ่ถูกส่งผ่าน Socket.IO ให้หน้าที่เปิดอยู่แล้วดึงข้อมูลใหม่จาก API
6. ข้อมูลเก็บใน PostgreSQL ผ่าน Prisma (`users`, `sessions`, `queue_entries`, `scores`)

## ฟีเจอร์

- **Auth:** login ด้วยรหัสนักศึกษาหรืออีเมล, ตรวจรหัสผ่านด้วย bcrypt, ออก JWT (7 วัน), `GET /auth/me`
- **Users & groups:** รายชื่อผู้ใช้, สร้างผู้ใช้, นำเข้าแบบ bulk, แก้ไข/ลบผู้ใช้, รายชื่อกลุ่ม, นักศึกษาในกลุ่ม, คะแนนรายบุคคล, แก้โปรไฟล์ด้วย `PATCH /users/:id`
- **Sessions:** สร้าง/ดู/ลบเซสชัน, ดูเซสชันที่เปิดอยู่, ปิดเซสชัน (คิวที่ยัง active ถูกเปลี่ยนเป็น `CANCELLED`)
- **Queue:** ต่อคิว, ดูคิวตัวเอง, ดูคิวทั้งเซสชัน, เรียก/คืน/จบ/ยกเลิก/ลบคิว; เลขคิวออกอัตโนมัติต่อเซสชัน
- **Scores:** ให้คะแนนตรง, ให้คะแนนจากคิวแล้ว mark `DONE` พร้อมกัน, ดูคะแนนตัวเอง/รายคน, แก้/ลบคะแนน; คะแนนถูก clamp ที่ 0–10
- **Realtime:** ประกาศ event ผ่าน Socket.IO เมื่อ session/queue/score เปลี่ยน

## เทคโนโลยีที่ใช้

| ด้าน | เทคโนโลยี |
| --- | --- |
| Runtime | Node.js 18+ (ES Modules, `"type": "module"`) |
| HTTP | Express 4 |
| Database | PostgreSQL ผ่าน Prisma 7 (`@prisma/client`, `@prisma/adapter-pg`, `pg`) |
| Auth | `jsonwebtoken`, `bcryptjs` |
| Realtime | Socket.IO 4 บน HTTP server เดียวกัน |
| Dev | `nodemon` |
| Mail | `nodemailer` (helper เดิม ยังไม่ถูกเรียกใช้ในโค้ดปัจจุบัน) |

## เริ่มต้นใช้งาน

### สิ่งที่ต้องเตรียม

- **Node.js 18+** และ npm
- **PostgreSQL** — ใช้ local หรือ project ฟรีของ Supabase ก็ได้
- (ถ้าใช้คู่กับ UI) [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web) รันที่ `http://localhost:5173`

### ขั้นตอน

```bash
git clone https://github.com/pp-2005/QueueLab-API.git
cd QueueLab-API
npm install

# สร้าง .env จาก .env.example
cp .env.example .env        # PowerShell: Copy-Item .env.example .env

# แก้ค่า DATABASE_URL, JWT_SECRET, CLIENT_URL ใน .env ก่อน
npm run db:push             # สร้าง tables จาก prisma/schema.prisma
npm run db:seed             # สร้าง ADMIN จาก SEED_ADMIN_* ใน .env (ถ้าไม่ตั้งจะข้าม)
npm run dev                 # nodemon index.js
```

- Server: <http://localhost:4000>
- Health check: <http://localhost:4000/api/health> → `{ "ok": true }`
- ดูรายละเอียดการตั้งค่าแบบเดิมได้ใน [SETUP.md](SETUP.md)
- รันคู่กับ frontend: `cd QueueLab-Web && npm run dev` → เปิด <http://localhost:5173>

> **หมายเหตุเรื่อง seed:** `prisma/seed.js` ไม่มีรหัสผ่านฝังในโค้ดแล้ว — ต้องตั้ง `SEED_ADMIN_EMAIL` และ `SEED_ADMIN_PASSWORD` (อย่างน้อย 8 ตัวอักษร) ใน `.env` ก่อน ถ้าไม่ตั้งจะข้ามการ seed และรันซ้ำจะไม่แก้ไขบัญชีที่มีอยู่

### ตัวแปรสภาพแวดล้อม

| ตัวแปร | จำเป็น | ค่าเริ่มต้น / ตัวอย่าง | หน้าที่ |
| --- | --- | --- | --- |
| `DATABASE_URL` | ใช่ | `postgresql://USER:PASSWORD@HOST:5432/queuelab` | PostgreSQL connection string — ใช้ใน `prisma.config.ts`, `utils/prisma.js`, `prisma/seed.js` |
| `JWT_SECRET` | ใช่ | random string ยาว ๆ (เช่น 32+ ตัวอักษร) | ใช้ sign/verify JWT (`routes/auth.js`, `middleware/auth.js`) |
| `PORT` | ไม่ | `4000` | พอร์ตของ HTTP + Socket.IO server |
| `CLIENT_URL` | แนะนำ | `http://localhost:5173` | origin ของ frontend — ใช้เป็น CORS ของทั้ง Express และ Socket.IO |
| `MAIL_USER` | ไม่ | — | helper เดิมของ nodemailer (ยังไม่ถูกเรียกใช้) |
| `MAIL_PASS` | ไม่ | — | helper เดิมของ nodemailer (ยังไม่ถูกเรียกใช้) |
| `MAIL_FROM` | ไม่ | — | helper เดิมของ nodemailer (ยังไม่ถูกเรียกใช้) |
| `SEED_ADMIN_EMAIL` | ไม่ (ต้องตั้งเมื่อรัน seed) | — | อีเมลของ ADMIN ที่ `prisma/seed.js` จะสร้าง |
| `SEED_ADMIN_PASSWORD` | ไม่ (ต้องตั้งเมื่อรัน seed) | — | รหัสผ่าน ADMIN (อย่างน้อย 8 ตัวอักษร) — ห้ามใช้ค่าจริงในไฟล์ที่ commit |
| `SEED_ADMIN_NAME` | ไม่ | `Admin` | ชื่อที่แสดงของ ADMIN |
| `SEED_ADMIN_STUDENT_ID` | ไม่ | `admin` | รหัสผู้ใช้ (`studentId`) ของ ADMIN — ต้องไม่ซ้ำกับที่มีอยู่ |

- `.env` อยู่ใน `.gitignore` — **ห้าม commit**; `.env.example` เป็นเพียงตัวอย่างที่มี placeholder
- `CLIENT_URL` ต้องตรงกับ origin จริงของเว็บ (ไม่รวม path เช่น `/` หรือ `/api`) ไม่งั้นจะติด CORS
- ถ้าไม่ตั้ง `CLIENT_URL` โค้ดจะ fallback เป็น `http://localhost:5173`

### Scripts

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | `nodemon index.js` — รีสตาร์ตเมื่อไฟล์เปลี่ยน |
| `npm start` | `node index.js` — รันตรง ๆ |
| `npm run build` | `chmod +x node_modules/.bin/prisma && node_modules/.bin/prisma generate && node_modules/.bin/prisma migrate deploy` |
| `npm run db:push` | `prisma db push` — sync schema เข้า DB (ใช้ตอน dev) |
| `npm run db:seed` | `node prisma/seed.js` — สร้าง ADMIN จาก env `SEED_ADMIN_*` (ถ้าไม่ตั้งจะข้าม) |
| `npm run db:studio` | `prisma studio` — เปิด UI ดูข้อมูล |

> `npm run build` เขียนไว้สำหรับ Linux/POSIX (`chmod`); บน Windows ให้รัน `npx prisma generate` และ `npx prisma migrate deploy` แทน

### Deploy (สรุป)

1. ตั้ง env `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL` (origin ของ frontend production) และ `PORT` (ถ้าผู้ให้บริการกำหนด)
2. Build: `npm run build` (generate client + `prisma migrate deploy`); Start: `npm start`
3. Host ต้องรองรับ WebSocket สำหรับ Socket.IO
4. ตั้ง `VITE_API_URL` / `VITE_SOCKET_URL` ฝั่ง [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web) ให้ชี้มาที่ URL ของ API นี้

## โครงสร้างโปรเจกต์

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
│  ├─ mail.js               # helper อีเมลเดิม (ไม่ถูก import ที่ไหน)
│  └─ date.js               # helper วันที่เดิม (ไม่ถูก import ที่ไหน)
├─ prisma/
│  ├─ schema.prisma         # models: User, Session, QueueEntry, Score + enums
│  ├─ seed.js               # seed ADMIN จาก SEED_ADMIN_* (ไม่มีรหัสผ่านในไฟล์)
│  └─ migrations/           # 20260513195051_init/migration.sql
├─ prisma.config.ts         # config ของ Prisma 7 (schema, datasource, seed)
├─ package.json
├─ .env.example
├─ SETUP.md
└─ README.md
```

## REST API

- Base URL: `http://localhost:4000/api` (ทุก path ด้านล่างต่อจาก `/api`)
- ส่ง token: `Authorization: Bearer <token>` (payload: `id`, `role`, `name`, `studentId`; อายุ 7 วัน)
- สิทธิ์: `login` = ต้องมี token ที่ถูกต้อง (`requireAuth`) · `ADMIN` = token + `role === 'ADMIN'` (`requireAdmin`) · `public` = ไม่ต้องมี token
- Error โดยทั่วไปเป็น JSON `{ "message": "..." }` (ข้อความภาษาไทย) พร้อม status `400 / 401 / 403 / 404 / 409 / 500`

### Auth

| Method | Endpoint | สิทธิ์ | รายละเอียด |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | public | body `{ identifier, password }`; `identifier` = รหัสนักศึกษา หรืออีเมล; สำเร็จคืน `{ token, user }` |
| `GET` | `/auth/me` | login | คืน user ปัจจุบันจาก Bearer token: `{ id, name, studentId, email, role }` |

### Users

| Method | Endpoint | สิทธิ์ | รายละเอียด |
| --- | --- | --- | --- |
| `GET` | `/users` | ADMIN | รายชื่อผู้ใช้ทั้งหมด (ไม่คืน `password`) เรียง `createdAt` desc |
| `POST` | `/users` | ADMIN | body `{ studentId, name, email, password, role?, group? }` — `role` เป็น `ADMIN` ได้ถ้าส่งมา; hash password ด้วย bcrypt |
| `POST` | `/users/bulk` | ADMIN | body `{ users: BulkUserRow[] }` — สร้าง `STUDENT` ใหม่ทีละคน; คืน `{ created, results, errors }`; ถ้าไม่ส่ง `password` จะใช้ `studentId` เป็นรหัสผ่านเริ่มต้น |
| `PATCH` | `/users/:id` | login | `ADMIN` แก้ผู้ใช้คนใดก็ได้ (`name`, `email`, `role`, `isActive`, `password`, `group`; ไม่แก้ `studentId`) · ผู้ใช้ทั่วไปแก้ได้เฉพาะบัญชีตัวเอง และเฉพาะ `name`/`email`/`password` — ส่ง `role`/`isActive`/`group` มาเองจะได้ `403` |
| `DELETE` | `/users/:id` | ADMIN | ลบผู้ใช้; ลบตัวเองไม่ได้ (`400`) |
| `GET` | `/users/groups` | ADMIN | รายชื่อกลุ่ม (distinct) ของ `STUDENT` ที่ `isActive` |
| `GET` | `/users/group/:group` | ADMIN | นักศึกษา (`STUDENT`, `isActive`) ในกลุ่มนั้น เรียง `studentId` |
| `GET` | `/users/:studentId/scores` | ADMIN | คะแนนของนักเรียน — **path param เป็น `studentId` จริง** (เช่น `65010001`) |

### Sessions

| Method | Endpoint | สิทธิ์ | รายละเอียด |
| --- | --- | --- | --- |
| `POST` | `/sessions` | ADMIN | สร้างเซสชันใหม่ (`isOpen: true`) → emit `session:opened` |
| `GET` | `/sessions` | ADMIN | รายการทั้งหมด เรียง `createdAt` desc พร้อม `queue` และ `openedBy` |
| `GET` | `/sessions/open` | login | เซสชันที่เปิดอยู่ล่าสุด (หรือ `null`) — ใช้ใน StudentDashboard |
| `GET` | `/sessions/:id` | login | เซสชันเดียว พร้อม `queue`, `user`, `calledBy`, `score` — `ADMIN` ดูได้ทุกเซสชัน, `STUDENT` ดูได้เฉพาะเซสชันที่เปิดอยู่ (ปิดแล้วได้ `403`) |
| `PATCH` | `/sessions/:id/close` | ADMIN | คิว `WAITING`/`CALLED` → `CANCELLED` แล้วตั้ง `isOpen: false` → emit `session:closed` |
| `DELETE` | `/sessions/:id` | ADMIN | ลบเซสชัน (queue entries ถูกลบตาม `onDelete: Cascade`) — ไม่มี event แจ้ง |

### Queue

| Method | Endpoint | สิทธิ์ | รายละเอียด |
| --- | --- | --- | --- |
| `POST` | `/queue` | login | body `{ sessionId, chapter }` → สร้าง `WAITING`, ออก `queueNumber` ถัดไป; `404` ไม่พบ session, `409` session ปิด หรือมีคิวบทเดียวกันค้างอยู่; emit `queue:created` |
| `GET` | `/queue/my` | login | คิวของตัวเองเฉพาะ `WAITING`/`CALLED` เรียง `createdAt` desc |
| `GET` | `/queue/session/:sessionId` | ADMIN | ทุกคิวในเซสชัน เรียง `queueNumber` asc |
| `PATCH` | `/queue/:id/call` | ADMIN | `WAITING` → `CALLED`, บันทึก `calledAt`/`calledById`; ถ้าผู้เรียกมีคิว `CALLED` ค้างในเซสชันนั้น → `400`; ถ้าคิวไม่ใช่ `WAITING` → `409`; emit `queue:statusChanged` |
| `PATCH` | `/queue/:id/uncall` | ADMIN | `CALLED` → `WAITING`, `calledAt: null` (เลขคิวยังเท่าเดิม); `409` ถ้าไม่ใช่ `CALLED`; emit `queue:statusChanged` |
| `PATCH` | `/queue/:id/done` | ADMIN | ตั้ง `DONE` + `doneAt` โดยไม่สร้างคะแนน; emit `queue:statusChanged` |
| `PATCH` | `/queue/:id/cancel` | login (เจ้าของ/ADMIN) | ตั้ง `CANCELLED`; `403` ถ้าไม่ใช่เจ้าของและไม่ใช่ ADMIN; emit `queue:statusChanged` |
| `DELETE` | `/queue/:id` | ADMIN | ลบคิวออกจากฐานข้อมูล; emit `queue:deleted` |

### Scores

| Method | Endpoint | สิทธิ์ | รายละเอียด |
| --- | --- | --- | --- |
| `POST` | `/scores` | ADMIN | body `{ studentId, chapter, score, feedback? }` — `studentId` = **`User.id`**; clamp 0–10; ถ้ามีคะแนนของนักเรียนคนนี้ในบทนี้แล้วจะ update; emit `score:issued` |
| `POST` | `/scores/from-queue/:queueId` | ADMIN | body `{ score, feedback? }` — สร้าง/อัปเดต `Score` ของคิวนั้นแล้วตั้งคิวเป็น `DONE` ใน transaction เดียวกัน; emit `queue:statusChanged` (room) + `score:issued`; คืน `Score` |
| `GET` | `/scores/my` | login | คะแนนของตัวเอง เรียง `gradedAt` desc |
| `GET` | `/scores/student/:studentId` | ADMIN | คะแนนของนักเรียน — **path param เป็น `User.id`** (ไม่ใช่รหัสนักศึกษา) |
| `PATCH` | `/scores/:id` | ADMIN | แก้ `score` (clamp 0–10) และ/หรือ `feedback`; emit `score:issued` |
| `DELETE` | `/scores/:id` | ADMIN | ลบคะแนน — ไม่มี event แจ้ง |

### Health

| Method | Endpoint | สิทธิ์ | รายละเอียด |
| --- | --- | --- | --- |
| `GET` | `/health` | public | `{ "ok": true }` — ใช้เช็กว่า server ยังทำงาน |

## Socket.IO

- Server ใช้ HTTP server เดียวกับ Express (`index.js`); CORS origin = `CLIENT_URL`
- Client เชื่อมที่ origin ของ API แล้ว emit `join:session` เพื่อเข้าห้อง `session:<sessionId>`
- **ไม่มีการ authenticate บน Socket.IO connection** — ใครต่อได้ก็เข้า room ได้ (ดูข้อควรระวัง)
- ไม่มี handler ของ `leave:session` ฝั่ง server; client แค่หลุดจากห้องเองตอน disconnect

**Client → Server**

| Event | Payload | ผล |
| --- | --- | --- |
| `join:session` | `sessionId` (string) | เข้าห้อง `session:<sessionId>` — รับ event ของคิวในเซสชันนั้น |

**Server → Client**

| Event | ส่งไปที่ | Payload | Trigger |
| --- | --- | --- | --- |
| `session:opened` | ทุก client | `session` | `POST /api/sessions` |
| `session:closed` | ทุก client | `session` (พร้อม queue) | `PATCH /api/sessions/:id/close` |
| `queue:created` | room `session:<id>` | `{ sessionId, queue }` | `POST /api/queue` |
| `queue:statusChanged` | room `session:<id>` | `{ sessionId, queue }` | `call`, `uncall`, `done`, `cancel`, `POST /scores/from-queue/:queueId` |
| `queue:deleted` | room `session:<id>` | `{ sessionId, queueId }` | `DELETE /api/queue/:id` |
| `score:issued` | ทุก client | `{ studentId, score }` | `POST /api/scores`, `POST /api/scores/from-queue/:queueId`, `PATCH /api/scores/:id` |

> **ยังไม่ได้ emit:** `session:updated`, `session:deleted` (frontend มี listener แต่ backend ยังไม่ส่ง) · `DELETE /sessions/:id` และ `DELETE /scores/:id` ไม่มี event

## โมเดลข้อมูล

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

| Model → table | ฟิลด์สำคัญ | ข้อจำกัด / ความสัมพันธ์ |
| --- | --- | --- |
| `User` → `users` | `id` (cuid), `studentId`, `name`, `email`, `password` (bcrypt hash), `role` (`ADMIN`/`STUDENT`, default `STUDENT`), `group?`, `isActive` (default `true`), `createdAt`, `updatedAt` | `studentId` unique, `email` unique |
| `Session` → `sessions` | `id`, `isOpen` (default `true`), `openedById`, `createdAt`, `updatedAt` | `openedBy` → `User`; มี `queue[]` |
| `QueueEntry` → `queue_entries` | `id`, `sessionId`, `userId`, `chapter` (Int), `queueNumber` (Int), `status` (default `WAITING`), `calledAt?`, `doneAt?`, `createdAt`, `calledById?` | unique `(sessionId, queueNumber)`; `session` onDelete Cascade; `score?` แบบ one-to-one |
| `Score` → `scores` | `id`, `studentId`, `gradedById`, `chapter`, `score` (Int), `maxScore` (default 10), `feedback?`, `queueEntryId?` (unique), `gradedAt`, `updatedAt` | `student` → `User`, `gradedBy` → `User`; `queueEntry` → `QueueEntry` |

Enums: `Role = ADMIN | STUDENT` · `QueueStatus = WAITING | CALLED | DONE | CANCELLED` (ชื่อคอลัมน์ใน DB เป็น snake_case ผ่าน `@map` / `@@map`)

## กติกาที่ server บังคับ

- **เลขคิว:** `queueNumber = max + 1` ต่อเซสชัน (คำนวณใน transaction), มี unique `(sessionId, queueNumber)` กันซ้ำ
- **ต่อคิวซ้ำ:** ปฏิเสธเมื่อมีคิว `WAITING`/`CALLED` ของ (`sessionId`, `userId`, `chapter`) เดิมอยู่แล้ว — คนละบทในเซสชันเดียวกันต่อได้ (frontend เป็นคนจำกัดให้ 1 คิวจริง ๆ)
- **เรียกคิว:** ทำใน `prisma.$transaction` — ต้องเป็น `WAITING`, TA หนึ่งคนมีคิว `CALLED` ได้ครั้งละ 1 คิวในเซสชันนั้น
- **ปิดเซสชัน:** คิว `WAITING`/`CALLED` ถูกเปลี่ยนเป็น `CANCELLED`; ไม่มี endpoint เปิดเซสชันเดิมซ้ำ
- **ให้คะแนน:** ค่า score ถูก clamp เป็น 0–10; `from-queue` เขียน `Score` และเปลี่ยนคิวเป็น `DONE` ใน transaction เดียวกัน
- **ไม่ตรวจ deadline ฝั่ง server:** การเช็ก deadline และ “ต่อคิวได้ทีละบท” เป็น logic ของ frontend เท่านั้น
- **JWT:** อายุ 7 วัน; ไม่มี refresh token/revocation; ผู้ใช้ต้อง `isActive: true` จึง login ได้

## การแก้ไขความปลอดภัยล่าสุด (2026-12-25)

- ลบรหัสผ่าน ADMIN ที่ hard-code ออกจาก `prisma/seed.js` — seed อ่านจาก `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`, `SEED_ADMIN_STUDENT_ID` และไม่มีค่าเริ่มต้นของรหัสผ่าน; `SETUP.md` ไม่แสดงบัญชี/รหัสผ่านเริ่มต้นอีก
- `PATCH /api/users/:id` — เพิ่มการตรวจสิทธิ์: ผู้ใช้ทั่วไปแก้ได้เฉพาะบัญชีตัวเองและเฉพาะ `name`/`email`/`password`; การแก้ `role`/`isActive`/`group` ต้องเป็น `ADMIN`
- `GET /api/sessions/:id` — `STUDENT` ดูได้เฉพาะเซสชันที่เปิดอยู่; เซสชันที่ปิดแล้วได้ `403` (ADMIN ยังดูได้ทุกเซสชัน)
- ลบ `error`/`stack` ที่หลุดใน response ของ `POST /api/sessions` และเอา debug `console.log` ออก (`routes/sessions.js`, `utils/prisma.js`)
- Untrack `node_modules/` (`git rm -r --cached node_modules`) + เพิ่ม `.gitignore` ที่มี `node_modules/`, `.env`, `.env.*`, `!.env.example` — ไฟล์ยังอยู่บนดิสก์และ `.env` ยังไม่ถูก track เหมือนเดิม
- **History rewrite:** ลบ `node_modules/` ออกจากทุก commit และ redact รหัสผ่าน/ข้อมูลบัญชีเดิมใน `prisma/seed.js` ทุกเวอร์ชัน — hash ของทุก commit เปลี่ยน และ 3 commits ที่มีเฉพาะการเปลี่ยนแปลงของ `node_modules` ถูกตัดออก (ดู “ประวัติการพัฒนา” ด้านล่าง)

> การแก้เหล่านี้เผยแพร่บน `main` และ `dev` แล้ว ประวัติเดิมถูกแทนที่ด้วย rewritten history

## ข้อควรระวังและงานที่ควรทำต่อ

- **ข้อมูลรับรองจาก seed เดิม:** history ปัจจุบัน redact แล้ว แต่ประวัติเดิมเคยอยู่บน public repo จึงควรเปลี่ยนรหัสผ่านของ ADMIN และบัญชีตัวอย่างที่เคย seed ในฐานข้อมูลจริง (ถ้าเคยใช้งาน) และตรวจสอบประวัติการเข้าถึง — history rewrite ใช้แทนการ rotate รหัสผ่านไม่ได้ และ GitHub อาจเก็บ object เก่าชั่วคราวหลัง force push
- **`node_modules`:** ไม่ได้ถูก track ใน history ปัจจุบันแล้ว (`.git` เหลือ ~0.16 MB) — หลัง clone ให้รัน `npm install` ตามคู่มือด้านบน
- **Socket.IO ไม่มี auth:** ต่อได้ทุก client และ `join:session` ได้ทุก session id (ยังไม่ได้แก้)
- **`POST /api/users/bulk`:** ถ้าไม่ส่ง `password` จะใช้ `studentId` เป็นรหัสผ่านเริ่มต้น (เดาง่าย) และเป็น create-only — ควรบังคับนโยบายรหัสผ่านที่แข็งแรง
- **ความไม่ตรงกันกับ frontend:** `POST /users/bulk` คืน `{ created, results, errors }` ไม่มี `updated` (แต่ UI แสดง `updated`), `GET /queue/my` คืนเฉพาะ `WAITING`/`CALLED` (UI มี logic สำหรับ `CANCELLED` ที่จะไม่ได้รับข้อมูล), `session:updated`/`session:deleted` ไม่ถูก emit
- **ยังไม่มี automated tests, validation layer (เช่น zod), rate limiting** และไม่มี logging/monitoring ที่เป็นระบบ; ไม่มี refresh token/revocation (JWT อายุ 7 วัน)
- **โค้ด legacy:** `utils/mail.js`, `utils/date.js` ไม่ได้ถูก import ในโค้ดปัจจุบัน (เป็นของโมเดล booking เดิม)

## ประวัติการพัฒนา (จาก `git log`)

`main` หลัง history rewrite (2026-12-25) มี 34 commits ยุค 5–21 พ.ค. 2026 + commits วันที่ 2026-12-25 — ผู้พัฒนาหลัก pp-2005 และ Pitchaa

| ช่วงเวลา | Commit ตัวอย่าง | สรุป |
| --- | --- | --- |
| 5 พ.ค. 2026 | `c9216fc` … `8ecb1c5` | เริ่มโปรเจกต์ Express + Prisma + PostgreSQL, `middleware/auth.js`, routes ของ auth/booking/session/user, `prisma/seed.js`, `.env.example`, `SETUP.md`; เพิ่ม `chapter`/`feedback` ให้ booking |
| 6 พ.ค. 2026 | `fdbae81`, `011c99d` | เพิ่ม admin setup route ชั่วคราว + realtime notifications; เพิ่ม skip booking |
| 13 พ.ค. 2026 | `61452be` … `0bbe441`, merge `6f6bde7` | **เปลี่ยน schema ใหม่:** `queue_entries` + `scores`, ลบ `routes/bookings.js`, เพิ่ม `routes/queues.js` และ `routes/scores.js`, อัปเดต sessions/users, seed ADMIN 6 คน, ลบ admin setup route; merge `dev` เข้า `main` |
| 14 พ.ค. 2026 | `6cd5fab` … `cefd41d` | ปรับ seed/migration config, build script; commit `cefd41d` ปลด `requireAdmin` ของ `PATCH /users/:id` |
| 15 พ.ค. 2026 | `e6ce15b`, `2d6107e` | ปิด session → ยกเลิกคิว WAITING/CALLED + เพิ่ม logging |
| 21 พ.ค. 2026 | `799cb5d` … `2e795af` | refactor การ init Prisma client, ปรับ error handling ของ close route, debug logging, แก้ close route ให้ใช้ `queueEntry` |
| 25 ธ.ค. 2026 | `0b9ead9` และ commit เอกสารถัดมา | README ใหม่, security hardening, history rewrite |

- หลัง rewrite: `main` = `0b9ead9` + commit เอกสาร; `dev` = `0bbe441` (rewritten) และถูก merge เข้า `main` ผ่าน `6f6bde7`
- **History rewrite 2026-12-25:** ลบ `node_modules` ออกจากทุก commit และ redact รหัสผ่าน/ข้อมูลบัญชีใน `prisma/seed.js` ทุกเวอร์ชัน — hash ของทุก commit เปลี่ยน; 3 commits เดิมที่มีการเปลี่ยนแปลงเฉพาะ `node_modules` กลายเป็นว่างและถูกตัดออก (เหลือ 34 commits ยุค พ.ค. จากเดิม 37)
- แนวคิดหลักของ commit รอบ 13 พ.ค. คือการย้ายจาก booking → queue + score (`8549daa feat: add queue management routes...`, `f998d46 feat: implement scores management routes...`)

## การเชื่อมต่อกับ frontend

- Frontend: [QueueLab-Web](https://github.com/pp-2005/QueueLab-Web) — ตั้ง `VITE_API_URL` และ `VITE_SOCKET_URL` ชี้ origin ของ API นี้; ตั้ง `CLIENT_URL` ฝั่ง API ให้เป็น origin ของเว็บ
- โค้ด frontend เรียกใช้ API ส่วนใหญ่ในตารางด้านบน (`services/api.ts`); รายละเอียด routing/socket events ดูใน README ของ frontend
- **จุดที่ต้องระวังเรื่องพารามิเตอร์:** `GET /users/:studentId/scores` รับ `studentId` จริง แต่ `GET /scores/student/:studentId` และ `studentId` ใน body ของ `POST /scores` เป็น `User.id` (cuid)
- Vite dev proxy ส่ง `/api` และ `/socket.io` (รวม WebSocket) จาก `http://localhost:5173` → `http://localhost:4000`

---

README นี้เรียบเรียงจากโค้ดและ `git log` หลัง history rewrite 2026-12-25 · อัปเดตสถานะการเผยแพร่ 29 ธ.ค. 2026
