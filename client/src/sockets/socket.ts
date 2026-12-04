
import { io, type Socket } from 'socket.io-client'

import type { ActivityAction } from '../services/activityApi'
import { getSessionToken } from '../services/authSession'

interface ChatMessage {
  id: string
  senderId: string
  recipientId: string
  content: string
  readAt: string | null
  createdAt: string
}

interface ChatSendAcknowledgement {
  success: boolean
  message?: string
  data?: ChatMessage
}

interface ServerToClientEvents {
  'chat:message': (message: ChatMessage) => void

  'presence:update': (payload: {
    userId: string
    status: 'online' | 'offline'
  }) => void

  'presence:snapshot': (payload: {
    userIds: string[]
  }) => void

  'activity:new': (payload: {
    id: string
    actorId: string
    actorName: string
    action: ActivityAction
    taskId: string
    taskTitle: string
    createdAt: string
  }) => void
}

interface ClientToServerEvents {
  'presence:request': () => void

  'chat:send': (
    payload: {
      recipientId: string
      content: string
    },
    acknowledge?: (
      response: ChatSendAcknowledgement
    ) => void
  ) => void
}

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000/api'

const SOCKET_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '')

const socket: Socket<
  ServerToClientEvents,
  ClientToServerEvents
> = io(SOCKET_BASE_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
})

export function setSocketAuthentication(): boolean {
  const token = getSessionToken()

  if (!token) {
    socket.auth = {}
    return false
  }

  socket.auth = { token }
  return true
}

export default socket

export type {
  ChatMessage,
  ChatSendAcknowledgement,
}
