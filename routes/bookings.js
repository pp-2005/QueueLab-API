import { Router } from 'express'
import { prisma } from '../index.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

// ต้องมีตัวแปรนี้เพื่อให้ระบบไม่อ่านค่า undefined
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
  } catch (err) { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// POST /bookings - แก้ไขให้ปลอดภัยและแจ้งเตือน Real-time
router.post('/', requireAuth, async (req, res) => {
  const { slotId, chapter } = req.body
  const userId = req.user.id

  // 1. ตรวจสอบความครบถ้วนของข้อมูล
  if (!slotId || !chapter) {
    return res.status(400).json({ message: 'กรุณาระบุ slot และบทที่ต้องการตรวจ' })
  }

  try {
    const newBooking = await prisma.$transaction(async (tx) => {
      // 2. ตรวจสอบ Slot และ Session
      const slot = await tx.slot.findUnique({
        where: { id: slotId },
        include: { booking: true, session: true },
      })

      if (!slot) throw new Error('NOT_FOUND')
      if (!slot.session.isOpen) throw new Error('SESSION_CLOSED')
      if (slot.booking && slot.booking.status !== 'CANCELLED') throw new Error('SLOT_OCCUPIED')

      // 3. เช็คว่านักศึกษาไม่มีคิวบทนี้ค้างอยู่
      const existing = await tx.booking.findFirst({
        where: { userId, chapter, status: 'PENDING' },
      })
      if (existing) throw new Error('ALREADY_PENDING')

      // 4. ล้างที่จองเก่า (ถ้ามี)
      if (slot.booking) {
        await tx.booking.delete({ where: { id: slot.booking.id } })
      }

      // 5. สร้างการจองใหม่
      return await tx.booking.create({
        data: { slotId, userId, chapter },
        include: bookingInclude, // ใช้ตัวแปร include ที่ประกาศไว้ด้านบน
      })
    })

    // แจ้งเตือน Real-time
    req.io.to(`session:${newBooking.slot.sessionId}`).emit('booking:created')
    res.status(201).json(newBooking)

  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ message: 'คิวนี้ถูกจองไปแล้ว' })
    
    const errorMessages = {
      'NOT_FOUND': 'ไม่พบ slot',
      'SESSION_CLOSED': 'รอบนี้ปิดรับจองแล้ว',
      'SLOT_OCCUPIED': 'คิวนี้ถูกจองตัดหน้าไปแล้ว',
      'ALREADY_PENDING': `คุณมีคิวบทที่ ${chapter} ที่รอตรวจอยู่แล้ว`
    }
    
    const status = err.message === 'NOT_FOUND' ? 404 : 409
    if (errorMessages[err.message]) {
        return res.status(status).json({ message: errorMessages[err.message] })
    }

    console.error('Booking Error:', err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาดในการจอง' })
  }
})

// DELETE /bookings/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({ 
        where: { id: req.params.id },
        include: { slot: true } 
    })
    
    if (!booking) return res.status(404).json({ message: 'ไม่พบการจอง' })
    if (booking.userId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ message: 'ไม่มีสิทธิ์' })
    }

    await prisma.booking.delete({ where: { id: req.params.id } })
    
    // แจ้งเตือนเพื่อนคนอื่นว่าคิวว่างแล้ว
    req.io.to(`session:${booking.slot.sessionId}`).emit('booking:cancelled')
    
    res.json({ message: 'ยกเลิกการจองแล้ว' })
  } catch (err) { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /bookings/:id/score - ให้คะแนนได้แน่นอน
router.patch('/:id/score', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { score, feedback } = req.body
    
    const updated = await prisma.booking.update({
      where: { id: req.params.id },
      data: {
        score: Math.min(10, Math.max(0, Number(score))),
        status: 'CHECKED',
        checkedAt: new Date(),
        feedback: feedback || null
      },
      include: bookingInclude,
    })
    
    // ส่ง Socket เพื่อให้หน้าจอฝั่งนักศึกษาอัปเดตคะแนนทันที
    req.io.emit('booking:statusChanged', updated)
    
    res.json(updated)
  } catch (err) { 
    console.error(err)
    res.status(500).json({ message: 'ไม่สามารถให้คะแนนได้' }) 
  }
})

// ตรวจสอบว่า URL ตรงกับที่เรียกจาก Frontend ( /bookings/:id/skip )
router.patch('/:id/skip', requireAuth, requireAdmin, async (req, res) => {
  const { id } = req.params;

  try {
    const updated = await prisma.booking.update({
      where: { id: id },
      data: {
        status: 'SKIPPED',
        checkedAt: new Date(),
      },
      include: { 
        slot: { include: { session: true } },
        user: { select: { name: true, studentId: true } }
      },
    });

    // ส่ง Socket แจ้งเตือนคนอื่นใน Session เดียวกัน
    if (req.io) {
      req.io.to(`session:${updated.slot.sessionId}`).emit('booking:statusChanged', updated);
    }

    res.json(updated);
  } catch (err) {
    console.error('Skip Error:', err);
    res.status(500).json({ message: 'ไม่สามารถข้ามคิวได้' });
  }
});

export default router