import { Router } from 'express'
import prisma from '../utils/prisma.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

const sessionInclude = {
  queue: {
    orderBy: { queueNumber: 'asc' },
    include: {
      user: { select: { id: true, name: true, studentId: true } },
    },
  },
  openedBy: { select: { id: true, name: true } },
}

// POST /sessions
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const session = await prisma.session.create({
      data: { openedById: req.user.id },
      include: sessionInclude,
    })
    req.io.emit('session:opened', session)
    res.status(201).json(session)
  } catch (err) {
    console.error("FULL ERROR:", err); // Look at your Terminal for this!
    res.status(500).json({ 
      message: 'เกิดข้อผิดพลาด', 
      error: err.message, // This will show you the exact error string in the browser
      stack: err.stack    // This shows where it happened
    })
  }
})

// GET /sessions
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const sessions = await prisma.session.findMany({
      orderBy: { createdAt: 'desc' },
      include: sessionInclude,
    })
    res.json(sessions)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /sessions/open 
router.get('/open', requireAuth, async (req, res) => {
  try {
    const session = await prisma.session.findFirst({
      where: { isOpen: true },
      orderBy: { createdAt: 'desc' },
      include: sessionInclude,
    })
    res.json(session ?? null)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /sessions/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const session = await prisma.session.findUnique({
      where: { id: req.params.id },
      include: {
        openedBy: { select: { id: true, name: true } },
        queue: {
          include: {
            user: { select: { id: true, name: true, studentId: true } },
            calledBy: { select: { id: true, name: true } },
            score: {
              select: {
                id: true, score: true, feedback: true,
                gradedBy: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: { queueNumber: 'asc' },
        },
      },
    })
    if (!session) return res.status(404).json({ message: 'ไม่พบ session' })
    res.json(session)
  } catch {
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

// PATCH /sessions/:id/close
router.patch('/:id/close', requireAuth, requireAdmin, async (req, res) => {
  console.log('hit close route', req.params.id)
  console.log('prisma type:', typeof prisma)
  console.log('prisma.queueEntry:', prisma?.queueEntry) 
  try {
    await prisma.queueEntry.updateMany({
      where: {
        sessionId: req.params.id,
        status: { in: ['WAITING', 'CALLED'] },
      },
      data: { status: 'CANCELLED' },
    })

    const session = await prisma.session.update({
      where: { id: req.params.id },
      data: { isOpen: false },
      include: sessionInclude,
    })

    req.io.emit('session:closed', session)
    res.json(session)
  } catch (err) {
    console.error('close error:', err.message)
    res.status(500).json({ message: err.message })
  }})

// DELETE /sessions/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await prisma.session.delete({ where: { id: req.params.id } })
    res.json({ message: 'ลบ session แล้ว' })
  } catch { res.status(404).json({ message: 'ไม่พบ session' }) }
})

export default router