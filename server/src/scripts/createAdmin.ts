
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

import { connectDatabase } from '../config/database.js'
import { User } from '../models/User.js'
import { registerSchema } from '../schemas/authSchema.js'

async function createAdmin(): Promise<void> {
  try {
    const name = process.env.ADMIN_NAME
    const email = process.env.ADMIN_EMAIL
    const password = process.env.ADMIN_PASSWORD

    // Validate supplied credentials
    const validation = registerSchema.safeParse({
      name,
      email,
      password,
    })

    if (!validation.success) {
      console.error('Invalid administrator details.')

      for (const issue of validation.error.issues) {
        console.error(`- ${issue.path.join('.')}: ${issue.message}`)
      }

      process.exitCode = 1
      return
    }

    const adminData = validation.data

    await connectDatabase()

    // Only allow initial administrator creation
    const existingAdmin = await User.exists({ role: 'admin' })

    if (existingAdmin) {
      console.error(
        'An administrator already exists. Bootstrap creation is disabled.'
      )
      process.exitCode = 1
      return
    }

    // Do not overwrite or promote an existing account
    const existingUser = await User.findOne({
      email: adminData.email,
    })

    if (existingUser) {
      console.error(
        'This email already belongs to an account. No changes were made.'
      )
      process.exitCode = 1
      return
    }

    const passwordHash = await bcrypt.hash(adminData.password, 12)

    const admin = await User.create({
      name: adminData.name,
      email: adminData.email,
      passwordHash,
      role: 'admin',
      isActive: true,
    })

    console.log('\nAdministrator created successfully.')
    console.log(`Name: ${admin.name}`)
    console.log(`Email: ${admin.email}`)
    console.log(`Role: ${admin.role}`)
  } catch (error) {
    console.error('Administrator creation failed.')

    if (error instanceof Error) {
      console.error(error.message)
    }

    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}

void createAdmin()
