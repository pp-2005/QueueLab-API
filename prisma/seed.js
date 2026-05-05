import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import pg from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import bcrypt from 'bcryptjs'

const { Pool } = pg

// แก้ไขการตั้งค่าส่วนนี้
const connectionString = process.env.DATABASE_URL
const pool = new Pool({ connectionString })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  const hashed = await bcrypt.hash('***REMOVED***', 10)

  const admin = await prisma.user.upsert({
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: '***REMOVED***',
      email: '***REMOVED***',
      password: hashed,
      role: 'ADMIN',
    },
  })

  console.log('Seeded admin:', admin.email)
  console.log('Login: ***REMOVED*** / ***REMOVED***')
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end() // ปิด pool เมื่อ seed เสร็จ
  })