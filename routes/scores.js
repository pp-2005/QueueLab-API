import { Router } from 'express'
import prisma from '../utils/prisma.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'


const router = Router()

const scoreInclude = {
  gradedBy: { select: { id: true, name: true } },
  student:  { select: { id: true, name: true, studentId: true } },
}

// POST /scores — give direct score
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { studentId, chapter, score, feedback } = req.body
    if (!studentId || !chapter || score == null) {
      return res.status(400).json({ message: 'กรุณากรอกข้อมูลให้ครบ' })
    }

    const chapNum = Number(chapter)
    const scoreVal = Math.min(10, Math.max(0, Number(score)))

    // check if score exists
    const existingScore = await prisma.score.findFirst({
      where: { studentId, chapter: chapNum }
    })

    let result
    if (existingScore) {
      // Update
      result = await prisma.score.update({
        where: { id: existingScore.id },
        data: { 
          score: scoreVal, 
          gradedById: req.user.id,
          feedback: feedback !== undefined ? feedback : existingScore.feedback 
        },
        include: scoreInclude,
      })
    } else {
      // Create
      result = await prisma.score.create({
        data: {
          studentId,
          gradedById: req.user.id,
          chapter: chapNum,
          score: scoreVal,
          feedback: feedback || null,
        },
        include: scoreInclude,
      })
    }

    req.io.emit('score:issued', { studentId, score: result })
    res.status(201).json(result)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

// POST /scores/from-queue/:queueId — give score from queue
router.post('/from-queue/:queueId', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { score, feedback } = req.body
    if (score == null) return res.status(400).json({ message: 'กรุณาระบุคะแนน' })

    const entry = await prisma.queueEntry.findUnique({
      where: { id: req.params.queueId },
      include: { user: true },
    })
    if (!entry) return res.status(404).json({ message: 'ไม่พบคิว' })

    const clampedScore = Math.min(10, Math.max(0, Number(score)))

    const result = await prisma.$transaction(async (tx) => {

      const existing = await tx.score.findFirst({
        where: { queueEntryId: entry.id },
      })

      const saved = existing
        ? await tx.score.update({
            where: { id: existing.id },
            data: {
              score:     clampedScore,
              feedback:  feedback || null,
              gradedById: req.user.id,  // update who graded it
              updatedAt: new Date(),    // update timestamp
            },
            include: scoreInclude,
          })
        : await tx.score.create({
            data: {
              studentId:    entry.userId,
              gradedById:   req.user.id,
              chapter:      entry.chapter,
              score:        clampedScore,
              feedback:     feedback || null,
              queueEntryId: entry.id,
            },
            include: scoreInclude,
          })

      // mark queue DONE
      const updatedQueue = await tx.queueEntry.update({
        where: { id: entry.id },
        data:  { status: 'DONE', doneAt: new Date() },
        include: { user: { select: { id: true, name: true, studentId: true } } },
      })

      return { saved, updatedQueue }
    })

    // tell TA dashboard that queue status changed
    req.io.to(`session:${entry.sessionId}`).emit('queue:statusChanged', {
      sessionId: entry.sessionId,
      queue: result.updatedQueue,
    })
    // tell student dashboard that score was issued
    req.io.emit('score:issued', { studentId: entry.userId, score: result.saved })

    res.status(201).json(result.saved)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'เกิดข้อผิดพลาด' })
  }
})

// GET /scores/my
router.get('/my', requireAuth, async (req, res) => {
  try {
    const scores = await prisma.score.findMany({
      where: { studentId: req.user.id },
      orderBy: { gradedAt: 'desc' },
      include: scoreInclude,
    })
    res.json(scores)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// GET /scores/student/:studentId
router.get('/student/:studentId', requireAuth, requireAdmin, async (req, res) => {
  try {
    const scores = await prisma.score.findMany({
      where: { studentId: req.params.studentId },
      orderBy: { gradedAt: 'desc' },
      include: scoreInclude,
    })
    res.json(scores)
  } catch { res.status(500).json({ message: 'เกิดข้อผิดพลาด' }) }
})

// PATCH /scores/:id — edit score or feedback
router.patch('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { score, feedback } = req.body
    const data = {}
    if (score != null) data.score = Math.min(10, Math.max(0, Number(score)))
    if (feedback !== undefined) data.feedback = feedback || null

    const updated = await prisma.score.update({
      where: { id: req.params.id },
      data,
      include: scoreInclude,
    })
    req.io.emit('score:issued', { studentId: updated.studentId, score: updated })
    res.json(updated)
  } catch { res.status(404).json({ message: 'ไม่พบคะแนน' }) }
})

// DELETE /scores/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await prisma.score.delete({ where: { id: req.params.id } })
    res.json({ message: 'ลบคะแนนแล้ว' })
  } catch { res.status(404).json({ message: 'ไม่พบคะแนน' }) }
})

export default router