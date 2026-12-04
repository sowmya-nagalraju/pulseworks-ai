
import type { Server as HttpServer } from 'node:http'

import {
  Server,
  type Socket,
} from 'socket.io'

import { env } from '../config/env.js'
import { Message } from '../models/Message.js'
import { User } from '../models/User.js'
import { sendMessageSchema } from '../schemas/chatSchema.js'
import { validateSession } from '../services/sessionService.js'

interface SocketUser {
  id: string
  name: string
  email: string
  role: 'admin' | 'member' | 'manager'
}

interface SocketData {
  user: SocketUser
  sessionId: string
}

interface ChatMessagePayload {
  id: string
  senderId: string
  recipientId: string
  content: string
  readAt: Date | null
  createdAt: Date
}

interface ChatSendAcknowledgement {
  success: boolean
  message?: string
  data?: ChatMessagePayload
}

interface ClientToServerEvents {
  'presence:request': () => void
  'chat:send': (
    payload: unknown,
    acknowledge?: (
      response: ChatSendAcknowledgement
    ) => void
  ) => void
}

interface ServerToClientEvents {
  'chat:message': (message: ChatMessagePayload) => void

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
    action: string
    taskId: string
    taskTitle: string
    createdAt: Date
  }) => void
}

type PulseSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>

type PulseServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>

let io: PulseServer | null = null

// Tracks active connections per user.
const onlineUsers = new Map<string, number>()

export function initializeSocketServer(
  httpServer: HttpServer
): PulseServer {
  io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  })

  // Authenticate every socket connection using its session token.
  io.use(async (socket: Socket, next) => {
    try {
      const token = socket.handshake.auth?.token

      if (
        typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(token)
      ) {
        return next(new Error('Authentication required'))
      }

      const session = await validateSession(token)

      if (!session) {
        return next(new Error('Invalid or expired authentication session'))
      }

      const user = await User.findById(session.userId)
        .select('_id name email role isActive')
        .lean()

      if (!user || !user.isActive) {
        return next(new Error('Invalid or inactive account'))
      }

      socket.data.user = {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      }

      socket.data.sessionId = session._id.toString()

      next()
    } catch {
      next(new Error('Unable to authenticate socket session'))
    }
  })

  io.on('connection', async (socket: PulseSocket) => {
    const authenticatedUser = socket.data.user
    const sessionId = socket.data.sessionId

    const userRoom = `user:${authenticatedUser.id}`
    const sessionRoom = `session:${sessionId}`

    await socket.join(userRoom)
    await socket.join(sessionRoom)

    if (authenticatedUser.role === 'admin') {
      await socket.join('role:admin')
    }

    // Add this connection before creating the snapshot.
    const previousConnections =
      onlineUsers.get(authenticatedUser.id) ?? 0

    onlineUsers.set(
      authenticatedUser.id,
      previousConnections + 1
    )

    // Send a complete presence snapshot to the new client.
    socket.emit('presence:snapshot', {
      userIds: [...onlineUsers.keys()].filter(
        (userId) => userId !== authenticatedUser.id
      ),
    })

    // Notify other clients when this user becomes online.
    if (previousConnections === 0) {
      socket.broadcast.emit('presence:update', {
        userId: authenticatedUser.id,
        status: 'online',
      })
    }

    console.log(
      `[Socket.IO] ${authenticatedUser.name} connected`
    )

    // Send the current online-user list when requested.
    socket.on('presence:request', () => {
      socket.emit('presence:snapshot', {
        userIds: [...onlineUsers.keys()].filter(
          (userId) => userId !== authenticatedUser.id
        ),
      })
    })

    socket.on('chat:send', async (payload, acknowledge) => {
      try {
        const now = Date.now()

        const rateState = socket.data as SocketData & {
          messageWindowStartedAt?: number
          messageCount?: number
        }

        if (
          !rateState.messageWindowStartedAt ||
          now - rateState.messageWindowStartedAt >= 10000
        ) {
          rateState.messageWindowStartedAt = now
          rateState.messageCount = 0
        }

        if ((rateState.messageCount ?? 0) >= 10) {
          acknowledge?.({
            success: false,
            message: 'Message rate limit exceeded. Try again shortly.',
          })
          return
        }

        rateState.messageCount =
          (rateState.messageCount ?? 0) + 1

        const validation = sendMessageSchema.safeParse(payload)

        if (!validation.success) {
          acknowledge?.({
            success: false,
            message: 'Invalid message data',
          })
          return
        }

        const messageData = validation.data

        if (messageData.recipientId === authenticatedUser.id) {
          acknowledge?.({
            success: false,
            message: 'You cannot message yourself',
          })
          return
        }

        const recipient = await User.findOne({
          _id: messageData.recipientId,
          isActive: true,
        }).select('_id')

        if (!recipient) {
          acknowledge?.({
            success: false,
            message: 'Recipient not found or inactive',
          })
          return
        }

        const savedMessage = await Message.create({
          senderId: authenticatedUser.id,
          recipientId: recipient._id,
          content: messageData.content,
          readAt: null,
        })

        const message: ChatMessagePayload = {
          id: savedMessage._id.toString(),
          senderId: authenticatedUser.id,
          recipientId: recipient._id.toString(),
          content: savedMessage.content,
          readAt: savedMessage.readAt,
          createdAt: savedMessage.createdAt ?? new Date(),
        }

        io?.to([
          `user:${authenticatedUser.id}`,
          `user:${recipient._id.toString()}`,
        ]).emit('chat:message', message)

        acknowledge?.({
          success: true,
          message: 'Message delivered',
          data: message,
        })
      } catch (error) {
        console.error(
          '[Socket.IO] Message delivery failed:',
          error
        )

        acknowledge?.({
          success: false,
          message: 'Unable to send message',
        })
      }
    })

    socket.on('disconnect', (reason) => {
      const activeConnections =
        onlineUsers.get(authenticatedUser.id) ?? 0

      if (activeConnections <= 1) {
        onlineUsers.delete(authenticatedUser.id)

        io?.emit('presence:update', {
          userId: authenticatedUser.id,
          status: 'offline',
        })
      } else {
        onlineUsers.set(
          authenticatedUser.id,
          activeConnections - 1
        )
      }

      console.log(
        `[Socket.IO] ${authenticatedUser.name} disconnected: ${reason}`
      )
    })
  })

  console.log('[Socket.IO] Server initialized')

  return io
}

// Disconnect only sockets belonging to the specified session.
export function disconnectSessionSockets(
  sessionId: string
): void {
  if (!io) {
    return
  }

  io.in(`session:${sessionId}`).disconnectSockets(true)
}

export function getSocketServer(): PulseServer {
  if (!io) {
    throw new Error('Socket.IO server has not been initialized')
  }

  return io
}
