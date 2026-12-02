
import { Router } from 'express'

import {
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
} from '../controllers/userController.js'

import {
  authenticate,
  requireAdmin,
} from '../middleware/authMiddleware.js'

import { validateBody } from '../middleware/validateRequest.js'

import {
  updateUserSchema,
} from '../schemas/userSchema.js'

const router = Router()

// All user-management routes require authentication and admin access
router.use(authenticate, requireAdmin)

// GET /api/users
router.get('/', getAllUsers)

// GET /api/users/:id
router.get('/:id', getUserById)

// PATCH /api/users/:id
router.patch(
  '/:id',
  validateBody(updateUserSchema),
  updateUser
)

// DELETE /api/users/:id
router.delete('/:id', deleteUser)

export default router
