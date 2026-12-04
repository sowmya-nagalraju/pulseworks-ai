
import mongoose from 'mongoose'
import { env } from './env.js'

export async function connectDatabase(
  uri: string = env.MONGODB_URI
): Promise<void> {
  try {
    await mongoose.connect(uri)

    console.log('MongoDB connected successfully')
    console.log(`Database: ${mongoose.connection.name}`)
  } catch (error) {
    console.error('MongoDB connection failed:', error)
    throw error
  }
}
