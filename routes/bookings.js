import { Router } from 'express'
import { prisma } from '../index.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

const bookingInclude = {
  slot: { include: { session: true } },
  user: { select: { id: true, name: true, studentId: true, email: true } },
}

// GET /bookings/my
router.get('/my', requireAuth, async (req, res) => {
  try {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user.id },
      include: bookingInclude,
      orderBy: { createdAt: 'desc' },
    })
    res.json(bookings)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// POST /bookings
router.post('/', requireAuth, async (req, res) => {
  try {
    const { slotId, chapter } = req.body
    if (!slotId || !chapter) return res.status(400).json({ message: 'กรุณาระบุ slot และบทที่ต้องการตรวจ' })
    if (chapter < 1 || chapter > 10) return res.status(400).json({ message: 'chapter ต้องอยู่ระหว่าง 1-10' })

    // เช็คว่า slot ว่างอยู่
    const slot = await prisma.slot.findUnique({
      where: { id: slotId },
      include: { booking: true, session: true },
    })
    if (!slot) return res.status(404).json({ message: 'ไม่พบ slot' })
    if (!slot.session.isOpen) return res.status(400).json({ message: 'รอบนี้ปิดรับจองแล้ว' })
    if (slot.booking && slot.booking.status !== 'CANCELLED') {
      return res.status(409).json({ message: 'slot นี้ถูกจองแล้ว' })
    }

    // เช็คว่านักศึกษาไม่มีการจอง chapter นี้อยู่แล้ว (PENDING)
    const existing = await prisma.booking.findFirst({
      where: { userId: req.user.id, chapter, status: 'PENDING' },
    })
    if (existing) return res.status(409).json({ message: `คุณมีคิวบทที่ ${chapter} อยู่แล้ว` })

    const booking = await prisma.booking.create({
      data: { slotId, userId: req.user.id, chapter },
      include: bookingInclude,
    })
    res.status(201).json(booking)
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// DELETE /bookings/:id  (cancel)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } })
    if (!booking) return res.status(404).json({ message: 'ไม่พบการจอง' })
    if (booking.userId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ message: 'ไม่มีสิทธิ์' })
    }
    const updated = await prisma.booking.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' },
      include: bookingInclude,
    })
    res.json(updated)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /bookings/:id/status  (admin)
router.patch('/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body
    const data = { status }
    if (status === 'CHECKED') data.checkedAt = new Date()
    const booking = await prisma.booking.update({
      where: { id: req.params.id }, data,
      include: bookingInclude,
    })
    res.json(booking)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /bookings/:id/score  (admin)
router.patch('/:id/score', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { score, feedback } = req.body
    const data = { score: Math.min(10, Math.max(0, Number(score))), status: 'CHECKED', checkedAt: new Date() }
    if (feedback) data.feedback = feedback
    const booking = await prisma.booking.update({
      where: { id: req.params.id }, data,
      include: bookingInclude,
    })
    res.json(booking)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

export default router