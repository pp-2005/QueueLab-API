import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import pg from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'

const { Pool } = pg

// 1. สร้าง Connection Pool
const connectionString = process.env.DATABASE_URL
const pool = new Pool({ connectionString })

// 2. นำ Pool ไปใส่ใน Prisma Adapter
const adapter = new PrismaPg(pool)

// 3. สร้าง Prisma Client
const prisma = new PrismaClient({ adapter })

console.log('prisma instance created:', !!prisma)

export default prisma