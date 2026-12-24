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

# ADMIN คนแรกสำหรับ seed (ตั้งก่อนรัน npm run db:seed)
# ใส่รหัสผ่านที่คาดเดายากอย่างน้อย 8 ตัวอักษรใน SEED_ADMIN_PASSWORD
SEED_ADMIN_EMAIL="admin@example.com"
SEED_ADMIN_PASSWORD=""
SEED_ADMIN_NAME="Admin"
SEED_ADMIN_STUDENT_ID="admin"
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

ตั้งค่า `SEED_ADMIN_EMAIL` และ `SEED_ADMIN_PASSWORD` (อย่างน้อย 8 ตัวอักษร) ใน `.env` ก่อน (จะตั้ง `SEED_ADMIN_NAME` / `SEED_ADMIN_STUDENT_ID` ด้วยก็ได้) แล้วรัน:

```bash
npm run db:seed
```

ถ้าไม่ตั้งตัวแปร seed ระบบจะข้ามการสร้างบัญชี — ไม่มีรหัสผ่านเริ่มต้นฝังอยู่ในโค้ดแล้ว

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
