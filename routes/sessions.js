import { Router } from 'express'
import { prisma } from '../index.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

const sessionInclude = {
  slots: {
    orderBy: { queueNumber: 'asc' },
    include: {
      booking: {
        include: {
          user: { select: { id: true, name: true, studentId: true, email: true } },
        },
      },
    },
  },
}

async function attachCreatorName(sessions) {
  const userIds = [...new Set(sessions.map(s => s.createdBy))]
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true },
  })
  const userMap = Object.fromEntries(users.map(u => [u.id, u.name]))
  return sessions.map(s => ({ ...s, createdByName: userMap[s.createdBy] ?? '' }))
}

async function autoCloseIfNeeded(sessionId) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { slots: { include: { booking: true } } },
  })
  if (!session || !session.isOpen) return
  const now = new Date()
  const lastSlot = session.slots[session.slots.length - 1]
  const allBooked = session.slots.every(sl => sl.booking && sl.booking.status !== 'CANCELLED')
  const timeOver  = lastSlot && new Date(lastSlot.endTime) < now
  if (allBooked || timeOver) {
    await prisma.session.update({ where: { id: sessionId }, data: { isOpen: false } })
  }
}

// GET /sessions
router.get('/', requireAuth, async (req, res) => {
  try {
    const sessions = await prisma.session.findMany({
      orderBy: { date: 'desc' },
      include: sessionInclude,
    })
    res.json(await attachCreatorName(sessions))
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /sessions/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const session = await prisma.session.findUnique({
      where: { id: req.params.id },
      include: sessionInclude,
    })
    if (!session) return res.status(404).json({ message: 'ไม่พบรอบ' })
    await autoCloseIfNeeded(session.id)
    const creator = await prisma.user.findUnique({ where: { id: session.createdBy }, select: { name: true } })
    res.json({ ...session, createdByName: creator?.name ?? '' })
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// POST /sessions
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { date, startTime, totalSlots, slotMinutes = 5 } = req.body
    if (!date || !startTime || !totalSlots) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' })
    }

    const [h, m] = startTime.split(':').map(Number)
    const firstStart = new Date(date)
    firstStart.setHours(h, m, 0, 0)
    const lastEnd = new Date(firstStart.getTime() + totalSlots * slotMinutes * 60000)

    // เช็ค overlap กับ session อื่นในวันเดียวกัน
    const dayStart = new Date(date)
    dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(date)
    dayEnd.setHours(23, 59, 59, 999)

    const overlap = await prisma.slot.findFirst({
      where: {
        startTime: { lt: lastEnd },
        endTime:   { gt: firstStart },
        session: {
          date: { gte: dayStart, lte: dayEnd },
        },
      },
    })
    if (overlap) {
      return res.status(409).json({ message: 'ช่วงเวลานี้ซ้อนกับรอบที่มีอยู่แล้ว กรุณาเลือกเวลาอื่น' })
    }

    const title = new Date(date).toLocaleDateString('th-TH', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    })

    const slots = Array.from({ length: totalSlots }, (_, i) => {
      const start = new Date(firstStart.getTime() + i * slotMinutes * 60000)
      const end   = new Date(start.getTime() + slotMinutes * 60000)
      return { queueNumber: i + 1, startTime: start, endTime: end }
    })

    const session = await prisma.session.create({
      data: {
        title,
        date: new Date(date),
        isOpen: true,
        slotMinutes,
        createdBy: req.user.id,
        slots: { create: slots },
      },
      include: sessionInclude,
    })
    res.status(201).json(session)
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /sessions/:id
router.patch('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { isOpen } = req.body
    const data = {}
    if (typeof isOpen === 'boolean') data.isOpen = isOpen
    const session = await prisma.session.update({
      where: { id: req.params.id }, data,
      include: sessionInclude,
    })
    res.json(session)
  } catch { res.status(404).json({ message: 'ไม่พบรอบ' }) }
})

// DELETE /sessions/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await prisma.session.delete({ where: { id: req.params.id } })
    res.json({ message: 'ลบรอบแล้ว' })
  } catch { res.status(404).json({ message: 'ไม่พบรอบ' }) }
})

export default router