
import { Router } from 'express'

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

import {
  uploadTaskDocument,
  getTaskDocuments,
} from '../controllers/documentController.js'

import { validateBody } from '../middleware/validateRequest.js'

import { uploadImage } from '../middleware/uploadMiddleware.js'
import { validateImageSignature } from '../middleware/validateImageSignature.js'

import {
  uploadDocument,
} from '../middleware/documentUploadMiddleware.js'

import {
  validateDocumentSignature,
} from '../middleware/validateDocumentSignature.js'

import { requireWorkspace } from '../middleware/workspaceMiddleware.js'
import { authenticate } from '../middleware/authMiddleware.js'

import {
  createTaskSchema,
  updateTaskSchema,
} from '../schemas/taskSchema.js'

const router = Router()

// All task routes require authentication and active workspace membership.
router.use(authenticate, requireWorkspace)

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

// POST /api/tasks/:id/documents
router.post(
  '/:id/documents',
  uploadDocument.single('file'),
  validateDocumentSignature,
  uploadTaskDocument
)

// GET /api/tasks/:id/documents
router.get(
  '/:id/documents',
  getTaskDocuments
)

export default router
