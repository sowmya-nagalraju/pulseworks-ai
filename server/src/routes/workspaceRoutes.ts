
import { Router } from 'express'

import { authenticate } from '../middleware/authMiddleware.js'
import { requireWorkspace } from '../middleware/workspaceMiddleware.js'
import { validateBody } from '../middleware/validateRequest.js'

import {
  createWorkspaceController,
  getUserWorkspacesController,
  getCurrentWorkspaceController,
} from '../controllers/workspaceController.js'

import {
  createWorkspaceSchema,
} from '../schemas/workspaceSchema.js'

const router = Router()

router.use(authenticate)

router.post(
  '/',
  validateBody(createWorkspaceSchema),
  createWorkspaceController
)

router.get(
  '/',
  getUserWorkspacesController
)

router.get(
  '/current',
  requireWorkspace,
  getCurrentWorkspaceController
)

export default router
