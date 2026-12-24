import { Router } from 'express'
import bcrypt from 'bcryptjs'
import prisma from '../utils/prisma.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

// GET /users
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, studentId: true, name: true, email: true, role: true, isActive: true, group: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })
    res.json(users)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /users/groups — distinct group names
router.get('/groups', requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await prisma.user.findMany({
      where: { role: 'STUDENT', group: { not: null }, isActive: true },
      select: { group: true },
      distinct: ['group'],
      orderBy: { group: 'asc' },
    })
    res.json(result.map(r => r.group).filter(Boolean))
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /users/group/:group — students in group
router.get('/group/:group', requireAuth, requireAdmin, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { group: req.params.group, role: 'STUDENT', isActive: true },
      select: { id: true, studentId: true, name: true, email: true, group: true },
      orderBy: { studentId: 'asc' },
    })
    res.json(users)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /users/:studentId/scores — bookings with scores for a student
router.get('/:studentId/scores', requireAuth, requireAdmin, async (req, res) => {
  try {
    const user = await prisma.user.findFirst({ where: { studentId: req.params.studentId } })
    if (!user) return res.status(404).json({ message: 'ไม่พบนักศึกษา' })
    const scores = await prisma.score.findMany({
      where: { studentId: user.id },
      include: { gradedBy: { select: { name: true } } },
      orderBy: { gradedAt: 'asc' },
    })
    res.json(scores)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// POST /users
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { studentId, name, email, password, role, group } = req.body
    if (!studentId || !name || !email || !password) return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' })
    const exists = await prisma.user.findFirst({ where: { OR: [{ email: email.toLowerCase() }, { studentId }] } })
    if (exists) return res.status(409).json({ message: 'รหัสนักศึกษาหรืออีเมลนี้มีอยู่แล้ว' })
    const hashed = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { studentId, name, email: email.toLowerCase(), password: hashed, role: role === 'ADMIN' ? 'ADMIN' : 'STUDENT', group: group || null },
      select: { id: true, studentId: true, name: true, email: true, role: true, isActive: true, group: true },
    })
    res.status(201).json(user)
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// POST /users/bulk
router.post('/bulk', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { users } = req.body
    const results = [], errors = []
    for (const u of users) {
      try {
        const hashed = await bcrypt.hash(u.password || u.studentId, 10)
        const user = await prisma.user.create({
          data: { studentId: u.studentId, name: u.name, email: u.email.toLowerCase(), password: hashed, role: 'STUDENT', group: u.group || null },
          select: { id: true, studentId: true, name: true, email: true },
        })
        results.push(user)
      } catch { errors.push({ studentId: u.studentId, error: 'มีอยู่แล้วหรือข้อมูลผิด' }) }
    }
    res.json({ created: results.length, errors, results })
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /users/:id
// - ADMIN: แก้ไขผู้ใช้คนใดก็ได้ (รวม role / isActive / group)
// - ผู้ใช้ทั่วไป: แก้ได้เฉพาะบัญชีตัวเอง และเฉพาะ name / email / password
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const isAdmin = req.user.role === 'ADMIN'
    const isSelf = req.params.id === req.user.id
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ message: 'ไม่มีสิทธิ์แก้ไขผู้ใช้คนอื่น' })
    }

    const { name, email, role, isActive, password, group } = req.body
    const data = {}
    if (name) data.name = name
    if (email) data.email = email.toLowerCase()
    if (password) data.password = await bcrypt.hash(password, 10)

    if (isAdmin) {
      if (role) {
        if (role !== 'ADMIN' && role !== 'STUDENT') {
          return res.status(400).json({ message: 'role ไม่ถูกต้อง' })
        }
        data.role = role
      }
      if (typeof isActive === 'boolean') data.isActive = isActive
      if (group !== undefined) data.group = group || null
    } else if (role !== undefined || isActive !== undefined || group !== undefined) {
      return res.status(403).json({ message: 'ไม่มีสิทธิ์แก้ไข role, isActive หรือ group' })
    }

    const user = await prisma.user.update({
      where: { id: req.params.id }, data,
      select: { id: true, studentId: true, name: true, email: true, role: true, isActive: true, group: true },
    })
    res.json(user)
  } catch { res.status(404).json({ message: 'ไม่พบผู้ใช้' }) }
})

// DELETE /users/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ message: 'ไม่สามารถลบตัวเองได้' })
    await prisma.user.delete({ where: { id: req.params.id } })
    res.json({ message: 'ลบผู้ใช้แล้ว' })
  } catch { res.status(404).json({ message: 'ไม่พบผู้ใช้' }) }
})

export default router
