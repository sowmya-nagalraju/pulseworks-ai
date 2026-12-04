
import { Router } from 'express'

import {
  getChatUsers,
  getConversation,
  sendMessage,
  getUnreadCount,
} from '../controllers/chatController.js'

import { authenticate } from '../middleware/authMiddleware.js'
import { validateBody } from '../middleware/validateRequest.js'
import { sendMessageSchema } from '../schemas/chatSchema.js'

const router = Router()

// Every chat endpoint requires authentication.
router.use(authenticate)

// GET /api/chat/users
router.get('/users', getChatUsers)

// GET /api/chat/unread-count
router.get('/unread-count', getUnreadCount)

// GET /api/chat/:userId/messages
router.get('/:userId/messages', getConversation)

// POST /api/chat/messages
router.post(
  '/messages',
  validateBody(sendMessageSchema),
  sendMessage
)

export default router
