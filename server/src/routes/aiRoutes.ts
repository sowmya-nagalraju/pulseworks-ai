
import { Router } from 'express'

import { authenticate } from '../middleware/authMiddleware.js'
import { aiRateLimitMiddleware } from '../middleware/aiRateLimitMiddleware.js'
import { validateBody } from '../middleware/validateRequest.js'
import {
  askDocumentSchema,
  summarizeTaskSchema,
} from '../schemas/aiSchema.js'
import {
  askDocument,
  summarizeTask,
} from '../controllers/aiController.js'
import { requireWorkspace } from '../middleware/workspaceMiddleware.js'

const router = Router()

router.post(
  '/summarize-task',
  authenticate,
  requireWorkspace,
  aiRateLimitMiddleware,
  validateBody(summarizeTaskSchema),
  summarizeTask
)

router.post(
  '/ask-document',
  authenticate,
  requireWorkspace,
  aiRateLimitMiddleware,
  validateBody(askDocumentSchema),
  askDocument
)

export default router
