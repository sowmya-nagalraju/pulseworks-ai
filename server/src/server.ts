
import app from './app.js'
import { env } from './config/env.js'
import { connectDatabase } from './config/database.js'

async function startServer(): Promise<void> {
  try {
    // Connect to MongoDB before accepting requests
    await connectDatabase()

    const server = app.listen(env.PORT, () => {
      console.log('-----------------------------------')
      console.log('       PULSEWORKS API SERVER')
      console.log('-----------------------------------')
      console.log(`Environment: ${env.NODE_ENV}`)
      console.log(`Port: ${env.PORT}`)
      console.log(`API: http://localhost:${env.PORT}/api`)
      console.log(`Health: http://localhost:${env.PORT}/api/health`)
      console.log('-----------------------------------')
    })

    const shutdown = (signal: string): void => {
      console.log(`${signal} received. Shutting down...`)

      server.close(() => {
        console.log('HTTP server closed.')

        void import('mongoose').then(async (mongoose) => {
          await mongoose.default.disconnect()
          console.log('MongoDB disconnected.')
          process.exit(0)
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
