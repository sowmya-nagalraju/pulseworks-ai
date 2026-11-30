
import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { User } from '../models/User.js'

import type {
  CreateUserInput,
  UpdateUserInput,
} from '../schemas/userSchema.js'

// CREATE USER
export const createUser: RequestHandler = async (req, res) => {
  const userData = req.body as CreateUserInput

  const user = await User.create({
    name: userData.name,
    email: userData.email,
    role: 'member',
    isActive: true,
  })

  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: user,
  })
}

// GET ALL USERS
export const getAllUsers: RequestHandler = async (_req, res) => {
  const users = await User.find()
    .select('name email role isActive createdAt updatedAt')
    .sort({ createdAt: -1 })
    .lean()

  res.status(200).json({
    success: true,
    count: users.length,
    data: users,
  })
}

// GET USER BY ID
export const getUserById: RequestHandler = async (req, res) => {
  const userId = req.params.id

  if (!mongoose.isValidObjectId(userId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid user ID',
    })
    return
  }

  const user = await User.findById(userId)
    .select('name email role isActive createdAt updatedAt')
    .lean()

  if (!user) {
    res.status(404).json({
      success: false,
      message: 'User not found',
    })
    return
  }

  res.status(200).json({
    success: true,
    data: user,
  })
}

// UPDATE USER
export const updateUser: RequestHandler = async (req, res) => {
  const userId = req.params.id

  if (!mongoose.isValidObjectId(userId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid user ID',
    })
    return
  }

  const updates = req.body as UpdateUserInput

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    {
      new: true,
      runValidators: true,
    }
  )
    .select('name email role isActive createdAt updatedAt')

  if (!user) {
    res.status(404).json({
      success: false,
      message: 'User not found',
    })
    return
  }

  res.status(200).json({
    success: true,
    message: 'User updated successfully',
    data: user,
  })
}

// DELETE USER
export const deleteUser: RequestHandler = async (req, res) => {
  const userId = req.params.id

  if (!mongoose.isValidObjectId(userId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid user ID',
    })
    return
  }

  const user = await User.findByIdAndDelete(userId)

  if (!user) {
    res.status(404).json({
      success: false,
      message: 'User not found',
    })
    return
  }

  res.status(200).json({
    success: true,
    message: 'User deleted successfully',
  })
}
