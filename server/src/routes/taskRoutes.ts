
import { Router } from 'express'

import { validateImageSignature } from '../middleware/validateImageSignature.js'

import {
  createTask,
  getAllTasks,
  getTaskById,
  updateTask,
  deleteTask,
} from '../controllers/taskController.js'

import {
  uploadTaskAttachment,
} from '../controllers/attachmentController.js'

import { validateBody } from '../middleware/validateRequest.js'
import { uploadImage } from '../middleware/uploadMiddleware.js'

import { authenticate } from '../middleware/authMiddleware.js'

import {
  createTaskSchema,
  updateTaskSchema,
} from '../schemas/taskSchema.js'

const router = Router()

// All task routes require authentication
router.use(authenticate)

// POST /api/tasks
router.post(
  '/',
  validateBody(createTaskSchema),
  createTask
)

// GET /api/tasks
router.get('/', getAllTasks)

// GET /api/tasks/:id
router.get('/:id', getTaskById)

// PATCH /api/tasks/:id
router.patch(
  '/:id',
  validateBody(updateTaskSchema),
  updateTask
)

// DELETE /api/tasks/:id
router.delete('/:id', deleteTask)

// POST /api/tasks/:id/attachments
router.post(
  '/:id/attachments',
  uploadImage.single('file'),
  validateImageSignature,
  uploadTaskAttachment
)

export default router
