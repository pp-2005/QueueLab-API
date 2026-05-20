import { Router } from 'express'
import prisma from '../utils/prisma.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

const entryInclude = {
  user: { select: { id: true, name: true, studentId: true } },
  calledBy: { select: { id: true, name: true } },
  score: { select: { id: true, score: true, feedback: true, } },
  session: { select: { id: true, isOpen: true } },
}

// POST /queue
router.post('/', requireAuth, async (req, res) => {
  const { sessionId, chapter } = req.body
  const userId = req.user.id
  if (!sessionId || !chapter) {
    return res.status(400).json({ message: 'กรุณาระบุ session และบทที่ต้องการตรวจ' })
  }
  try {
    const entry = await prisma.$transaction(async (tx) => {
      const session = await tx.session.findUnique({ where: { id: sessionId } })
      if (!session) throw new Error('NOT_FOUND')
      if (!session.isOpen) throw new Error('SESSION_CLOSED')

      const existing = await tx.queueEntry.findFirst({
        where: { sessionId, userId, chapter, status: { in: ['WAITING', 'CALLED'] } },
      })
      if (existing) throw new Error('ALREADY_IN_QUEUE')

      const last = await tx.queueEntry.findFirst({
        where: { sessionId },
        orderBy: { queueNumber: 'desc' },
      })
      const queueNumber = (last?.queueNumber ?? 0) + 1

      return tx.queueEntry.create({
        data: { sessionId, userId, chapter, queueNumber },
        include: entryInclude,
      })
    })
    req.io.to(`session:${sessionId}`).emit('queue:created', { sessionId, queue: entry })
    res.status(201).json(entry)
  } catch (err) {
    const map = {
      NOT_FOUND:        [404, 'ไม่พบ session'],
      SESSION_CLOSED:   [409, 'session ปิดรับคิวแล้ว'],
      ALREADY_IN_QUEUE: [409, `คุณมีคิวบทที่ ${chapter} ค้างอยู่แล้ว`],
    }
    const [status, message] = map[err.message] ?? [500, 'เกิดข้อผิดพลาด']
    res.status(status).json({ message })
  }
})

// GET /queue/my
router.get('/my', requireAuth, async (req, res) => {
  try {
    const entries = await prisma.queueEntry.findMany({
      where: { userId: req.user.id, status: { in: ['WAITING', 'CALLED'] } },
      include: entryInclude,
      orderBy: { createdAt: 'desc' },
    })
    res.json(entries)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /queue/session/:sessionId
router.get('/session/:sessionId', requireAuth, requireAdmin, async (req, res) => {
  try {
    const entries = await prisma.queueEntry.findMany({
      where: { sessionId: req.params.sessionId },
      orderBy: { queueNumber: 'asc' },
      include: entryInclude,
    })
    res.json(entries)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /queue/:id/call — ป้องกัน multi-TA race ด้วย transaction
router.patch('/:id/call', requireAuth, requireAdmin, async (req, res) => {
  try {
    const entry = await prisma.$transaction(async (tx) => {
      const current = await tx.queueEntry.findUnique({
        where: { id: req.params.id },
        select: { sessionId: true, status: true },
      })
      if (!current) throw { code: 404, message: 'ไม่พบคิว' }
      if (current.status !== 'WAITING') throw { code: 409, message: 'คิวนี้ถูกเรียกไปแล้ว' }

      const myActiveCall = await tx.queueEntry.findFirst({
        where: { 
          sessionId: current.sessionId, 
          status: 'CALLED',
          calledById: req.user.id // เช็กเฉพาะของตัวเอง
        },
      })
      if (myActiveCall) throw { code: 400, message: 'คุณมีคิวที่กำลังตรวจค้างอยู่ กรุณาตรวจให้เสร็จก่อน' }

      return tx.queueEntry.update({
        where: { id: req.params.id },
        data: { 
          status: 'CALLED', 
          calledAt: new Date(),
          calledById: req.user.id,
        },
        include: { user: true, calledBy: { select: { name: true } } },
      })
    })

    req.io.to(`session:${entry.sessionId}`).emit('queue:statusChanged', {
      sessionId: entry.sessionId,
      queue: entry,
    })
    res.json(entry)
  } catch (err) {
    if (err.code === 409) return res.status(409).json({ message: err.message })
    if (err.code === 404) return res.status(404).json({ message: err.message })
    console.error(err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

// PATCH /queue/:id/uncall — CALLED → WAITING (queueNumber ไม่เปลี่ยน)
router.patch('/:id/uncall', requireAuth, requireAdmin, async (req, res) => {
  try {
    const entry = await prisma.queueEntry.update({
      where: { id: req.params.id, status: 'CALLED' },
      data: { status: 'WAITING', calledAt: null },
      include: { user: { select: { id: true, name: true, studentId: true } } },
    })
    req.io.to(`session:${entry.sessionId}`).emit('queue:statusChanged', {
      sessionId: entry.sessionId,
      queue: entry,
    })
    res.json(entry)
  } catch (err) {
    // Prisma throws P2025 ถ้า where ไม่ match (status ไม่ใช่ CALLED หรือไม่พบ id)
    if (err.code === 'P2025') return res.status(409).json({ message: 'คิวนี้ไม่ได้อยู่ในสถานะกำลังเรียก' })
    console.error(err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

// PATCH /queue/:id/done
router.patch('/:id/done', requireAuth, requireAdmin, async (req, res) => {
  try {
    const entry = await prisma.queueEntry.update({
      where: { id: req.params.id },
      data: { status: 'DONE', doneAt: new Date() },
      include: entryInclude,
    })
    req.io.to(`session:${entry.sessionId}`).emit('queue:statusChanged', {
      sessionId: entry.sessionId,
      queue: entry,
    })
    res.json(entry)
  } catch { res.status(404).json({ message: 'ไม่พบคิว' }) }
})

// PATCH /queue/:id/cancel
router.patch('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const entry = await prisma.queueEntry.findUnique({ where: { id: req.params.id } })
    if (!entry) return res.status(404).json({ message: 'ไม่พบคิว' })
    if (entry.userId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ message: 'ไม่มีสิทธิ์' })
    }
    const updated = await prisma.queueEntry.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' },
      include: entryInclude,
    })
    req.io.to(`session:${entry.sessionId}`).emit('queue:statusChanged', {
      sessionId: entry.sessionId,
      queue: updated,
    })
    res.json(updated)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// DELETE /queue/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const entry = await prisma.queueEntry.delete({ where: { id: req.params.id } })
    req.io.to(`session:${entry.sessionId}`).emit('queue:deleted', {
      sessionId: entry.sessionId,
      queueId: entry.id,
    })
    res.json({ message: 'ลบคิวแล้ว' })
  } catch { res.status(404).json({ message: 'ไม่พบคิว' }) }
})

export default router