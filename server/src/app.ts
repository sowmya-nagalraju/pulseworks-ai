
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import morgan from 'morgan'

import { env } from './config/env.js'

import taskRoutes from './routes/taskRoutes.js'
import userRoutes from './routes/userRoutes.js'
import authRoutes from './routes/authRoutes.js'
import aiRoutes from './routes/aiRoutes.js'
import workspaceRoutes from './routes/workspaceRoutes.js'
import chatRoutes from './routes/chatRoutes.js'
import activityRoutes from './routes/activityRoutes.js'

import { notFoundMiddleware } from './middleware/notFoundMiddleware.js'
import { errorMiddleware } from './middleware/errorMiddleware.js'

const app = express()

// Authenticated workspace API


// Security headers
app.use(helmet())

// Restrict cross-origin requests to the approved frontend
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin === env.CLIENT_URL) {
        callback(null, true)
        return
      }

      const error = new Error('Origin not allowed by CORS')
      Object.assign(error, { status: 403 })

      callback(error)
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: [
  'Content-Type',
  'Authorization',
  'X-Workspace-Id',
],
  })
)

// Request body parsing with size limits
app.use(express.json({ limit: '10kb' }))
app.use(express.urlencoded({ extended: false, limit: '10kb' }))

// HTTP request logging
if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'))
}

// Health-check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'PulseWorks API is running',
    timestamp: new Date().toISOString(),
  })
})

// Authentication API routes
app.use('/api/auth', authRoutes)

// Workspace API routes
app.use('/api/workspaces', workspaceRoutes)

// Task API routes
app.use('/api/tasks', taskRoutes)

// User API routes
app.use('/api/users', userRoutes)

// AI API routes
app.use('/api/ai', aiRoutes)

// Authenticated workspace activity API
app.use('/api/activities', activityRoutes)

// Authenticated private workspace chat API
app.use('/api/chat', chatRoutes)

// Handle unknown routes
app.use(notFoundMiddleware)

// Centralized error handling (must remain last)
app.use(errorMiddleware)

export default app
