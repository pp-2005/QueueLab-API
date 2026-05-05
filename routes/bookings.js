import { Router } from 'express'
import { prisma } from '../index.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { sendBookingConfirmation } from '../utils/mail.js'

const router = Router()

router.get('/my', requireAuth, async (req, res) => {
  try {
    const bookings = await prisma.booking.findMany({
      where: { userId: req.user.id },
      include: { slot: { include: { session: true } } },
      orderBy: { createdAt: 'desc' },
    })
    res.json(bookings)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

router.post('/', requireAuth, async (req, res) => {
  try {
    const { slotId } = req.body
    if (!slotId) return res.status(400).json({ message: 'กรุณาระบุ slot' })
    const slot = await prisma.slot.findUnique({
      where: { id: slotId }, include: { session: true, booking: true },
    })
    if (!slot) return res.status(404).json({ message: 'ไม่พบ slot' })
    if (!slot.session.isOpen) return res.status(400).json({ message: 'รอบนี้ยังไม่เปิดรับจอง' })
    if (slot.booking) return res.status(409).json({ message: 'slot นี้ถูกจองแล้ว' })

    // ห้ามจองถ้าเวลาผ่านไปเกิน 2 นาที
    const slotStartPlus2 = new Date(new Date(slot.startTime).getTime() + 2 * 60000)
    if (slotStartPlus2 < new Date()) return res.status(400).json({ message: 'หมดเวลาจอง slot นี้แล้ว' })

    const existing = await prisma.booking.findFirst({
      where: { userId: req.user.id, slot: { sessionId: slot.sessionId }, status: { in: ['PENDING', 'CHECKED'] } },
    })
    if (existing) return res.status(409).json({ message: 'คุณจองรอบนี้แล้ว' })

    const booking = await prisma.booking.create({
      data: { slotId, userId: req.user.id },
      include: { slot: { include: { session: true } }, user: { select: { name: true, email: true, studentId: true } } },
    })
    req.io.emit('booking:created', { sessionId: slot.sessionId, slotId, booking })
    sendBookingConfirmation(booking).catch(console.error)
    res.status(201).json(booking)
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { slot: true } })
    if (!booking) return res.status(404).json({ message: 'ไม่พบการจอง' })
    if (booking.userId !== req.user.id && req.user.role !== 'ADMIN') return res.status(403).json({ message: 'ไม่มีสิทธิ์' })
    if (booking.status === 'CHECKED') return res.status(400).json({ message: 'ไม่สามารถยกเลิกหลังตรวจแล้ว' })
    const updated = await prisma.booking.update({ where: { id: req.params.id }, data: { status: 'CANCELLED' }, include: { slot: true } })
    req.io.emit('booking:cancelled', { sessionId: booking.slot.sessionId, bookingId: booking.id, slotId: booking.slotId })
    res.json(updated)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

router.patch('/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status, note } = req.body
    if (!['CHECKED', 'SKIPPED', 'PENDING'].includes(status)) return res.status(400).json({ message: 'status ไม่ถูกต้อง' })
    const booking = await prisma.booking.update({
      where: { id: req.params.id },
      data: { status, note: note || undefined, checkedAt: status === 'CHECKED' ? new Date() : undefined },
      include: { slot: { include: { session: true } }, user: { select: { name: true, studentId: true } } },
    })
    req.io.emit('booking:statusChanged', { sessionId: booking.slot.sessionId, booking })
    res.json(booking)
  } catch { res.status(404).json({ message: 'ไม่พบการจอง' }) }
})

// PATCH /bookings/:id/score
router.patch('/:id/score', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { score, feedback } = req.body
    const s = Number(score)
    if (isNaN(s) || s < 0 || s > 10) return res.status(400).json({ message: 'คะแนนต้องอยู่ระหว่าง 0-10' })
    const booking = await prisma.booking.update({
      where: { id: req.params.id },
      data: { score: s, feedback: feedback || null },
      include: { slot: { include: { session: true } }, user: { select: { name: true, studentId: true } } },
    })
    req.io.emit('booking:statusChanged', { sessionId: booking.slot.sessionId, booking })
    res.json(booking)
  } catch { res.status(404).json({ message: 'ไม่พบการจอง' }) }
})

export default router
