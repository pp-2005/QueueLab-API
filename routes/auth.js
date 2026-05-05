import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../index.js'

const router = Router()

router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body
    if (!identifier || !password) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' })
    }
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier.toLowerCase() }, { studentId: identifier }],
        isActive: true,
      },
    })
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'รหัสนักศึกษา/อีเมล หรือรหัสผ่านไม่ถูกต้อง' })
    }
    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name, studentId: user.studentId },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )
    res.json({
      token,
      user: { id: user.id, name: user.name, studentId: user.studentId, email: user.email, role: user.role },
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

router.get('/me', async (req, res) => {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) return res.status(401).json({ message: 'Unauthorized' })
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET)
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, name: true, studentId: true, email: true, role: true },
    })
    if (!user) return res.status(404).json({ message: 'ไม่พบผู้ใช้' })
    res.json(user)
  } catch {
    res.status(401).json({ message: 'Token ไม่ถูกต้อง' })
  }
})

// POST /auth/setup — สร้าง admin คนแรก (ใช้ได้เฉพาะตอนยังไม่มี admin ในระบบ)
router.post('/setup', async (req, res) => {
  try {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } })
    if (adminCount > 0) {
      return res.status(403).json({ message: 'มี Admin อยู่แล้ว ไม่สามารถใช้ route นี้ได้' })
    }
    const { studentId, name, email, password } = req.body
    if (!studentId || !name || !email || !password) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' })
    }
    const hashed = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { studentId, name, email: email.toLowerCase(), password: hashed, role: 'ADMIN', group: 'admin' },
      select: { id: true, studentId: true, name: true, email: true, role: true },
    })
    res.status(201).json({ message: 'สร้าง Admin สำเร็จ', user })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

export default router