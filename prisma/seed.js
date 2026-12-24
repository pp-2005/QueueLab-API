import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import pg from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import bcrypt from 'bcryptjs'

const { Pool } = pg

const connectionString = process.env.DATABASE_URL
const pool = new Pool({ connectionString })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

// สร้าง ADMIN จากค่าที่ตั้งใน .env เท่านั้น — ไม่มีรหัสผ่าน hard-code ในไฟล์
// ต้องตั้ง SEED_ADMIN_EMAIL และ SEED_ADMIN_PASSWORD ก่อนรัน `npm run db:seed`
async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.SEED_ADMIN_PASSWORD
  const name = process.env.SEED_ADMIN_NAME?.trim() || 'Admin'
  const studentId = process.env.SEED_ADMIN_STUDENT_ID?.trim() || 'admin'

  if (!email || !password) {
    console.log('ข้ามการ seed: ตั้ง SEED_ADMIN_EMAIL และ SEED_ADMIN_PASSWORD ใน .env ก่อน')
    return
  }
  if (password.length < 8) {
    throw new Error('SEED_ADMIN_PASSWORD ต้องยาวอย่างน้อย 8 ตัวอักษร')
  }

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    console.log(`มีผู้ใช้ ${email} อยู่แล้ว — ไม่แก้ไข`)
    return
  }

  const idTaken = await prisma.user.findUnique({ where: { studentId } })
  if (idTaken) {
    throw new Error(`SEED_ADMIN_STUDENT_ID "${studentId}" ถูกใช้แล้ว`)
  }

  await prisma.user.create({
    data: {
      studentId,
      name,
      email,
      password: await bcrypt.hash(password, 10),
      role: 'ADMIN',
    },
  })
  console.log(`สร้าง ADMIN ${email} สำเร็จ`)
}

main()
  .catch((err) => {
    console.error(err?.message ?? err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end()
  })
