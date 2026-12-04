
import type { Request, Response, NextFunction } from 'express'

import { User } from '../models/User.js'
import { validateSession } from '../services/sessionService.js'

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authorization = req.headers.authorization

    const match = authorization?.match(
      /^Bearer ([a-f0-9]{64})$/i
    )

    const token = match?.[1]

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const session = await validateSession(token)

    if (!session) {
      res.status(401).json({
        success: false,
        message: 'Invalid or expired authentication session',
      })
      return
    }

    const user = await User.findById(session.userId).select(
      '_id name email role isActive'
    )

    if (!user || !user.isActive) {
      res.status(401).json({
        success: false,
        message: 'Invalid or inactive account',
      })
      return
    }

    req.user = {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    }

    req.sessionId = session._id.toString()

    next()
  } catch {
    res.status(401).json({
      success: false,
      message: 'Unable to authenticate this session',
    })
  }
}

export const requireAdmin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({
      success: false,
      message: 'Administrator access required',
    })
    return
  }

  next()
}
