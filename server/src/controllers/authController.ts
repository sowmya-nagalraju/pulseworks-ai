
import type { Request, Response } from 'express'
import bcrypt from 'bcryptjs'

import { User } from '../models/User.js'
import type { RegisterInput, LoginInput } from '../schemas/authSchema.js'

import {
  createSession,
  revokeSession,
} from '../services/sessionService.js'

import {
  disconnectSessionSockets,
} from '../sockets/socketServer.js'

// Register a new member
export const register = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { name, email, password } = req.body as RegisterInput

  const existingUser = await User.findOne({ email })

  if (existingUser) {
    res.status(409).json({
      success: false,
      message: 'An account with this email already exists',
    })
    return
  }

  const passwordHash = await bcrypt.hash(password, 12)

  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'member',
    isActive: true,
  })

  const session = await createSession(user._id.toString())

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: {
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
  })
}

// Log in an existing user
export const login = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { email, password } = req.body as LoginInput

  const user = await User.findOne({ email }).select('+passwordHash')

  if (!user || !user.passwordHash) {
    res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    })
    return
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash
  )

  if (!passwordMatches || !user.isActive) {
    res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    })
    return
  }

  const session = await createSession(user._id.toString())

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
  })
}

// Log out the current session
export const logout = async (
  req: Request,
  res: Response
): Promise<void> => {
  const authorization = req.headers.authorization
  const match = authorization?.match(/^Bearer ([a-f0-9]{64})$/i)
  const token = match?.[1]

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  const revoked = await revokeSession(token)

  if (!revoked) {
    res.status(401).json({
      success: false,
      message: 'Session is already invalid or expired',
    })
    return
  }

  if (req.sessionId) {
    disconnectSessionSockets(req.sessionId)
  }

  res.status(200).json({
    success: true,
    message: 'Logout successful',
  })
}

// Retrieve the authenticated user's profile
export const getCurrentUser = (
  req: Request,
  res: Response
): void => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.user._id.toString(),
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
      },
    },
  })
}
