import { Router } from 'express'
import { prisma } from '../index.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { addMinutes, parseISO } from '../utils/date.js'

const router = Router()

router.get('/', requireAuth, async (req, res) => {
  try {
    const sessions = await prisma.session.findMany({
      orderBy: [{ chapter: 'asc' }, { date: 'desc' }],
      include: {
        slots: {
          include: { booking: { include: { user: { select: { id: true, name: true, studentId: true } } } } },
          orderBy: { queueNumber: 'asc' },
        },
      },
    })
    res.json(sessions)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const session = await prisma.session.findUnique({
      where: { id: req.params.id },
      include: {
        slots: {
          include: { booking: { include: { user: { select: { id: true, name: true, studentId: true, email: true } } } } },
          orderBy: { queueNumber: 'asc' },
        },
      },
    })
    if (!session) return res.status(404).json({ message: 'ไม่พบรอบ' })
    res.json(session)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { title, chapter, date, startTime, totalSlots, slotMinutes = 5 } = req.body
    if (!title || !date || !startTime || !totalSlots) return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' })
    const baseDate = parseISO(`${date}T${startTime}`)
    const session = await prisma.session.create({
      data: {
        title, chapter: chapter ? Number(chapter) : null,
        date: parseISO(date), slotMinutes, createdBy: req.user.id,
        slots: {
          create: Array.from({ length: totalSlots }, (_, i) => ({
            queueNumber: i + 1,
            startTime: addMinutes(baseDate, i * slotMinutes),
            endTime: addMinutes(baseDate, (i + 1) * slotMinutes),
          })),
        },
      },
      include: { slots: { orderBy: { queueNumber: 'asc' } } },
    })
    res.status(201).json(session)
  } catch (err) { console.error(err); res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

router.patch('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { isOpen, title, chapter } = req.body
    const session = await prisma.session.update({
      where: { id: req.params.id },
      data: {
        ...(typeof isOpen === 'boolean' && { isOpen }),
        ...(title && { title }),
        ...(chapter !== undefined && { chapter: chapter ? Number(chapter) : null }),
      },
    })
    req.io.emit('session:updated', session)
    res.json(session)
  } catch { res.status(404).json({ message: 'ไม่พบรอบ' }) }
})

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await prisma.session.delete({ where: { id: req.params.id } })
    req.io.emit('session:deleted', { id: req.params.id })
    res.json({ message: 'ลบรอบแล้ว' })
  } catch { res.status(404).json({ message: 'ไม่พบรอบ' }) }
})

export default router
