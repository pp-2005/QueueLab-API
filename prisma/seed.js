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

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: 'T-***REMOVED***',
      email: '***REMOVED***',
      password: await bcrypt.hash('***REMOVED***', 10),
      role: 'ADMIN',
    },
  })

  const admin2 = await prisma.user.upsert({
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: '***REMOVED***',
      email: '***REMOVED***',
      password: await bcrypt.hash('***REMOVED***', 10),
      role: 'ADMIN',
    },
  })

  const admin3 = await prisma.user.upsert({
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: '***REMOVED***',
      email: '***REMOVED***',
      password: await bcrypt.hash('***REMOVED***', 10),
      role: 'ADMIN',
    },
  })

  const admin4 = await prisma.user.upsert({
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: '***REMOVED***',
      email: '***REMOVED***',
      password: await bcrypt.hash('***REMOVED***', 10),
      role: 'ADMIN',
    },
  })

  const admin5 = await prisma.user.upsert({
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: '***REMOVED***',
      email: '***REMOVED***',
      password: await bcrypt.hash('***REMOVED***', 10),
      role: 'ADMIN',
    },
  })

  const admin6 = await prisma.user.upsert({  
    where: { email: '***REMOVED***' },
    update: {},
    create: {
      studentId: '***REMOVED***',
      name: '***REMOVED***',
      email: '***REMOVED***',
      password: await bcrypt.hash('***REMOVED***', 10),
      role: 'ADMIN',
    },
  })
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end() // close connection pool when done
  })