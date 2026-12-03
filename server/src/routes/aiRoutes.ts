
import { Router } from 'express'

import { authenticate } from '../middleware/authMiddleware.js'
import { aiRateLimitMiddleware } from '../middleware/aiRateLimitMiddleware.js'
import { validateBody } from '../middleware/validateRequest.js'
import { summarizeTaskSchema } from '../schemas/aiSchema.js'
import { summarizeTask } from '../controllers/aiController.js'

const router = Router()

router.post(
  '/summarize-task',
  authenticate,
  aiRateLimitMiddleware,
  validateBody(summarizeTaskSchema),
  summarizeTask
)

export default router
