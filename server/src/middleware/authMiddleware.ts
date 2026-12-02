
import type { Request, Response, NextFunction } from 'express'
import { User } from '../models/User.js'
import {
  getAuthCookieName,
  verifyToken,
} from '../services/authService.js'

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.cookies?.[getAuthCookieName()]

    if (!token || typeof token !== 'string') {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const payload = verifyToken(token)

    const user = await User.findById(payload.sub).select(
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

    next()
  } catch {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token',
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
