
import type { ChatMessage } from '../sockets/socket'
import { getSessionToken } from './authSession'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000/api'

export interface ChatUser {
  id: string
  name: string
  role: 'admin' | 'member'
}

interface ChatUsersResponse {
  success: boolean
  message?: string
  data: ChatUser[]
}

interface ConversationResponse {
  success: boolean
  message?: string
  data: ChatMessage[]
}

interface UnreadCountResponse {
  success: boolean
  message?: string
  data: {
    count: number
  }
}

interface SendMessageResponse {
  success: boolean
  message?: string
  data: ChatMessage
}

async function chatRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers)

  headers.set('Accept', 'application/json')

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const token = getSessionToken()

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'omit',
    headers,
  })

  const result = await response.json() as {
    success: boolean
    message?: string
    data?: unknown
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Chat request failed.'
    )
  }

  return result as T
}

export async function fetchChatUsers(): Promise<ChatUser[]> {
  const result = await chatRequest<ChatUsersResponse>(
    '/chat/users'
  )

  return result.data
}

export async function fetchConversation(
  userId: string
): Promise<ChatMessage[]> {
  const result = await chatRequest<ConversationResponse>(
    `/chat/${encodeURIComponent(userId)}/messages`
  )

  return result.data
}

export async function fetchUnreadCount(): Promise<number> {
  const result = await chatRequest<UnreadCountResponse>(
    '/chat/unread-count'
  )

  return result.data.count
}

export async function sendChatMessage(
  recipientId: string,
  content: string
): Promise<ChatMessage> {
  const result = await chatRequest<SendMessageResponse>(
    '/chat/messages',
    {
      method: 'POST',
      body: JSON.stringify({
        recipientId,
        content,
      }),
    }
  )

  return result.data
}
