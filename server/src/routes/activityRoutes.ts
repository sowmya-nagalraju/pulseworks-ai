
import { Router } from 'express'

import { getActivities } from '../controllers/activityController.js'
import { authenticate } from '../middleware/authMiddleware.js'

const router = Router()

router.use(authenticate)

router.get('/', getActivities)

export default router
