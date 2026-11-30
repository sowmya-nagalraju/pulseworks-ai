
import { Router } from 'express'

import {
  createTask,
  getAllTasks,
  getTaskById,
  updateTask,
  deleteTask,
} from '../controllers/taskController.js'

import { validateBody } from '../middleware/validateRequest.js'

import {
  createTaskSchema,
  updateTaskSchema,
} from '../schemas/taskSchema.js'

const router = Router()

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

export default router
