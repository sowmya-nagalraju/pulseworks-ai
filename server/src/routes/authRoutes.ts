
import { Router } from 'express'

import {
  register,
  login,
  logout,
  getCurrentUser,
} from '../controllers/authController.js'

import { authenticate } from '../middleware/authMiddleware.js'
import { validateBody } from '../middleware/validateRequest.js'

import {
  registerSchema,
  loginSchema,
} from '../schemas/authSchema.js'

const router = Router()

// Public authentication routes
router.post('/register', validateBody(registerSchema), register)
router.post('/login', validateBody(loginSchema), login)

// Protected session routes
router.post('/logout', authenticate, logout)
router.get('/me', authenticate, getCurrentUser)

export default router
