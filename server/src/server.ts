
import { createServer } from 'node:http'
import mongoose from 'mongoose'

import app from './app.js'
import { env } from './config/env.js'
import { connectDatabase } from './config/database.js'
import { initializeSocketServer } from './sockets/socketServer.js'

async function startServer(): Promise<void> {
  try {
    await connectDatabase()

    const server = createServer(app)

    const socketServer = initializeSocketServer(server)

    server.listen(env.PORT, () => {
      console.log('-----------------------------------')
      console.log('       PULSEWORKS API SERVER')
      console.log('-----------------------------------')
      console.log(`Environment: ${env.NODE_ENV}`)
      console.log(`Port: ${env.PORT}`)
      console.log(`API: http://localhost:${env.PORT}/api`)
      console.log(`Health: http://localhost:${env.PORT}/api/health`)
      console.log('Socket.IO: Enabled')
      console.log('-----------------------------------')
    })

    const shutdown = (signal: string): void => {
      console.log(`${signal} received. Shutting down...`)

      socketServer.close(() => {
        console.log('HTTP and Socket.IO servers closed.')

        void mongoose.disconnect().then(() => {
          console.log('MongoDB disconnected.')
          process.exit(0)
        }).catch((error: unknown) => {
          console.error('MongoDB disconnection failed:', error)
          process.exit(1)
        })
      })
    }

    process.once('SIGINT', () => shutdown('SIGINT'))
    process.once('SIGTERM', () => shutdown('SIGTERM'))
  } catch (error) {
    console.error('Unable to start PulseWorks API:', error)
    process.exit(1)
  }
}

void startServer()
