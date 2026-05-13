import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { createServer } from 'http'
import { Server } from 'socket.io'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
export const prisma = new PrismaClient({ adapter })

const app = express()
const httpServer = createServer(app)

export const io = new Server(httpServer, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true },
})

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }))
app.use(express.json())

// Attach io to req for use in route handlers
app.use((req, _res, next) => { req.io = io; next() })

// Routes
import authRoutes from './routes/auth.js'
import userRoutes from './routes/users.js'
import sessionRoutes from './routes/sessions.js'
// import bookingRoutes from './routes/bookings.js'
import queueRoutes from './routes/queues.js'
import scoreRoutes from './routes/scores.js'

app.use('/api/queue', queueRoutes)
app.use('/api/scores', scoreRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/sessions', sessionRoutes)
// app.use('/api/bookings', bookingRoutes)

app.get('/api/health', (_req, res) => res.json({ ok: true }))

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id)
  socket.on('join:session', (sessionId) => socket.join(`session:${sessionId}`))
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id))
})

const PORT = process.env.PORT || 4000
httpServer.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`))
