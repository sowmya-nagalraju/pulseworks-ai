
import { Router } from 'express'

import {
  createUser,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
} from '../controllers/userController.js'

import { validateBody } from '../middleware/validateRequest.js'

import {
  createUserSchema,
  updateUserSchema,
} from '../schemas/userSchema.js'

const router = Router()

// POST /api/users
router.post(
  '/',
  validateBody(createUserSchema),
  createUser
)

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
