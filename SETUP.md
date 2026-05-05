# QueueLab API — Setup Guide

## Requirements
- Node.js 18+
- PostgreSQL (local หรือใช้ Supabase ฟรีก็ได้)

## 1. Install dependencies
```bash
npm install
```

## 2. สร้าง .env
copy `.env.example` เป็น `.env` แล้วแก้ค่า:

```
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/queuelab"
JWT_SECRET="เปลี่ยนเป็น random string ยาวๆ"
PORT=4000
CLIENT_URL="http://localhost:5173"

# Email (ถ้าไม่ใช้ให้เว้นว่างไว้ได้)
MAIL_USER=""
MAIL_PASS=""
MAIL_FROM=""
```

### วิธีรับ DATABASE_URL ฟรีจาก Supabase
1. ไป https://supabase.com → สร้าง project ฟรี
2. Settings → Database → Connection string → URI
3. copy มาใส่ใน DATABASE_URL

## 3. สร้าง tables
```bash
npx prisma db push
```

## 4. สร้าง admin user เริ่มต้น
```bash
node prisma/seed.js
```
จะได้ account: `***REMOVED***` / `***REMOVED***`

## 5. รัน server
```bash
npm run dev
```
Server จะรันที่ http://localhost:4000

---

## ลำดับการรันทั้งระบบ
1. Terminal 1: `cd QueueLab-API && npm run dev`
2. Terminal 2: `cd QueueLab-Web && npm run dev`
3. เปิด http://localhost:5173
