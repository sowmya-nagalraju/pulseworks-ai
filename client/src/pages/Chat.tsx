
import { useCallback, useEffect, useState } from 'react'
import {
  MessageCircle,
  Send,
  User,
  Users,
  Circle,
  Loader2,
  RefreshCw,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import socket, {
  type ChatMessage,
  type ChatSendAcknowledgement,
} from '../sockets/socket'

import {
  fetchChatUsers,
  fetchConversation,
  fetchUnreadCount,
  type ChatUser,
} from '../services/chatApi'

function formatMessageTime(dateString: string): string {
  const date = new Date(dateString)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function Chat() {
  const { user } = useAuth()

  const [users, setUsers] = useState<ChatUser[]>([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [messageInput, setMessageInput] = useState('')

  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(
    new Set()
  )

  const [unreadCount, setUnreadCount] = useState(0)

  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [isConnected, setIsConnected] = useState(socket.connected)

  const [error, setError] = useState('')
  const [usersError, setUsersError] = useState('')

  const selectedUser = users.find(
    (item) => item.id === selectedUserId
  )

  const loadUsers = useCallback(async () => {
    try {
      setUsersError('')
      const data = await fetchChatUsers()

      setUsers(data)

      setSelectedUserId((currentId) => {
        if (currentId && data.some((item) => item.id === currentId)) {
          return currentId
        }

        return ''
      })
    } catch (err) {
      setUsersError(
        err instanceof Error
          ? err.message
          : 'Unable to load workspace members.'
      )
    } finally {
      setIsLoadingUsers(false)
    }
  }, [])

  const loadUnreadCount = useCallback(async () => {
    try {
      const count = await fetchUnreadCount()
      setUnreadCount(count)
    } catch (err) {
      console.error('[Chat] Unable to load unread count:', err)
    }
  }, [])

  // Load workspace members and unread message count.
  useEffect(() => {
    void loadUsers()
    void loadUnreadCount()
  }, [loadUsers, loadUnreadCount])

  // Monitor the existing authenticated Socket.IO connection.
  useEffect(() => {
    const handleConnect = () => {
      setIsConnected(true)
    }

    const handleDisconnect = () => {
      setIsConnected(false)
    }

    const handleConnectError = () => {
      setIsConnected(false)
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)

    setIsConnected(socket.connected)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)
    }
  }, [])


  // Listen for incoming messages and presence changes.
  useEffect(() => {
    if (!user) {
      return
    }

    const handleIncomingMessage = (message: ChatMessage) => {
        console.log('[CHAT EVENT RECEIVED]', {
  currentUserId: user.id,
  selectedUserId,
  message,
})
      const belongsToCurrentConversation =
        message.senderId === selectedUserId ||
        message.recipientId === selectedUserId

      if (belongsToCurrentConversation) {
        setMessages((currentMessages) => {
          const exists = currentMessages.some(
            (item) => item.id === message.id
          )

          if (exists) {
            return currentMessages
          }

          return [...currentMessages, message]
        })

        if (
          message.senderId === selectedUserId &&
          message.recipientId === user.id
        ) {
          void fetchConversation(selectedUserId)
            .then((data) => {
              setMessages(data)
              return loadUnreadCount()
            })
            .catch((err) => {
              console.error(
                '[Chat] Unable to refresh conversation:',
                err
              )
            })
        }
      } else if (message.recipientId === user.id) {
        setUnreadCount((count) => count + 1)
      }
    }

    const handlePresenceUpdate = (payload: {
      userId: string
      status: 'online' | 'offline'
    }) => {
      setOnlineUsers((currentUsers) => {
        const updatedUsers = new Set(currentUsers)

        if (payload.status === 'online') {
          updatedUsers.add(payload.userId)
        } else {
          updatedUsers.delete(payload.userId)
        }

        return updatedUsers
      })
    }

    const handlePresenceSnapshot = (payload: {
      userIds: string[]
    }) => {
      setOnlineUsers(new Set(payload.userIds))
    }

    const requestPresenceSnapshot = () => {
      socket.emit('presence:request')
    }

    socket.on('chat:message', handleIncomingMessage)
    socket.on('presence:update', handlePresenceUpdate)
    socket.on('presence:snapshot', handlePresenceSnapshot)
    socket.on('connect', requestPresenceSnapshot)

    // The socket may already be connected before Chat mounts.
    if (socket.connected) {
      requestPresenceSnapshot()
    }

    return () => {
      socket.off('chat:message', handleIncomingMessage)
      socket.off('presence:update', handlePresenceUpdate)
      socket.off('presence:snapshot', handlePresenceSnapshot)
      socket.off('connect', requestPresenceSnapshot)
    }
  }, [user?.id, selectedUserId, loadUnreadCount])


  // Load conversation history whenever a member is selected.
  useEffect(() => {
    if (!selectedUserId) {
      setMessages([])
      return
    }

    let cancelled = false

    const loadConversation = async () => {
      try {
        setIsLoadingMessages(true)
        setError('')
        setMessages([])

        const data = await fetchConversation(selectedUserId)

        if (!cancelled) {
          setMessages(data)
          await loadUnreadCount()
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load conversation.'
          )
        }
      } finally {
        if (!cancelled) {
          setIsLoadingMessages(false)
        }
      }
    }

    void loadConversation()

    return () => {
      cancelled = true
    }
  }, [selectedUserId, loadUnreadCount])

  const handleSendMessage = () => {
    const content = messageInput.trim()

    if (!content || !selectedUserId || isSending) {
      return
    }

    if (!socket.connected) {
      setError('Chat connection is unavailable. Please reconnect.')
      return
    }

    setIsSending(true)
    setError('')

    socket.emit(
      'chat:send',
      {
        recipientId: selectedUserId,
        content,
      },
      (response: ChatSendAcknowledgement) => {
        setIsSending(false)

       console.log('[CHAT SEND ACKNOWLEDGEMENT]', response)

if (!response.success) {
  console.error('[CHAT SEND FAILED]', response.message)
  setError(response.message || 'Unable to send message.')
  return
}

console.log('[CHAT MESSAGE SAVED]', response.data)

setMessageInput('')
      }
    )
  }

  const handleSelectUser = (memberId: string) => {
    setSelectedUserId(memberId)
    setError('')
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900">
          Team Chat
        </h1>

        <p className="text-sm text-slate-500 mt-2">
          Communicate with your workspace members in real time.
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <MessageCircle size={20} className="text-blue-600" />

            <h2 className="font-bold text-slate-900">
              Messages
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {unreadCount > 0 && (
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                {unreadCount} unread
              </span>
            )}

            <span className={`flex items-center gap-1.5 text-xs font-medium ${
              isConnected ? 'text-emerald-600' : 'text-red-500'
            }`}>
              <Circle
                size={9}
                fill="currentColor"
              />
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] min-h-[550px]">
          {/* MEMBER LIST */}
          <aside className="border-b md:border-b-0 md:border-r border-slate-200">
            <div className="px-4 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users size={17} className="text-slate-500" />

                <h3 className="text-sm font-semibold text-slate-800">
                  Workspace Members
                </h3>
              </div>

              <button
                type="button"
                onClick={() => void loadUsers()}
                disabled={isLoadingUsers}
                className="text-slate-400 hover:text-blue-600 disabled:opacity-50"
                aria-label="Refresh members"
              >
                <RefreshCw
                  size={16}
                  className={isLoadingUsers ? 'animate-spin' : ''}
                />
              </button>
            </div>

            {isLoadingUsers ? (
              <div className="flex justify-center py-10">
                <Loader2 className="animate-spin text-blue-600" />
              </div>
            ) : usersError ? (
              <div className="p-4 text-sm text-red-600">
                {usersError}
              </div>
            ) : users.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <User className="mx-auto text-slate-300" size={28} />

                <p className="text-sm text-slate-500 mt-3">
                  No other workspace members found.
                </p>
              </div>
            ) : (
              <div className="max-h-[420px] md:max-h-[550px] overflow-y-auto">
                {users.map((member) => {
                  const isOnline = onlineUsers.has(member.id)
                  const isSelected = selectedUserId === member.id

                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => handleSelectUser(member.id)}
                      className={`w-full flex items-center gap-3 px-4 py-4 text-left border-b border-slate-100 transition ${
                        isSelected
                          ? 'bg-blue-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="relative flex-shrink-0">
                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-semibold">
                          {member.name.charAt(0).toUpperCase()}
                        </div>

                        <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                          isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                        }`} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-800 truncate">
                          {member.name}
                        </p>

                        <p className="text-xs text-slate-500 capitalize mt-1">
                          {isOnline ? 'Online' : 'Offline'} · {member.role}
                        </p>
                      </div>

                      {isSelected && (
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </aside>

          {/* CONVERSATION */}
          <div className="flex flex-col min-h-[550px]">
            {!selectedUser ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                <div className="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center">
                  <MessageCircle size={30} className="text-blue-600" />
                </div>

                <h3 className="font-semibold text-slate-800 mt-5">
                  Your conversations
                </h3>

                <p className="text-sm text-slate-500 mt-2 max-w-xs">
                  Select a workspace member to start a private conversation.
                </p>
              </div>
            ) : (
              <>
                {/* CONVERSATION HEADER */}
                <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200">
                  <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center font-semibold text-blue-700">
                    {selectedUser.name.charAt(0).toUpperCase()}
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {selectedUser.name}
                    </h3>

                    <p className="text-xs text-slate-500 capitalize mt-1">
                      {onlineUsers.has(selectedUser.id)
                        ? 'Online'
                        : 'Offline'} · {selectedUser.role}
                    </p>
                  </div>
                </div>

                {/* MESSAGE HISTORY */}
                <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[430px] bg-slate-50">
                  {isLoadingMessages ? (
                    <div className="flex justify-center py-10">
                      <Loader2 className="animate-spin text-blue-600" />
                    </div>
                  ) : error ? (
                    <div className="text-center text-sm text-red-600 py-8">
                      {error}
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="text-center py-12">
                      <MessageCircle
                        size={28}
                        className="mx-auto text-slate-300"
                      />

                      <p className="text-sm text-slate-500 mt-3">
                        No messages yet.
                      </p>

                      <p className="text-xs text-slate-400 mt-1">
                        Send the first message to start this conversation.
                      </p>
                    </div>
                  ) : (
                    messages.map((message) => {
                      const isMine = message.senderId === user?.id

                      return (
                        <div
                          key={message.id}
                          className={`flex ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-sm ${
                            isMine
                              ? 'bg-blue-600 text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}>
                            <p className="text-sm whitespace-pre-wrap break-words">
                              {message.content}
                            </p>

                            <p className={`text-[10px] mt-2 text-right ${
                              isMine ? 'text-blue-100' : 'text-slate-400'
                            }`}>
                              {formatMessageTime(message.createdAt)}
                            </p>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                {/* MESSAGE INPUT */}
                <form
                  className="p-4 border-t border-slate-200 bg-white"
                  onSubmit={(event) => {
                    event.preventDefault()
                    handleSendMessage()
                  }}
                >
                  {error && (
                    <p className="text-xs text-red-600 mb-2">
                      {error}
                    </p>
                  )}

                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(event) => setMessageInput(event.target.value)}
                      placeholder="Write a message..."
                      maxLength={2000}
                      disabled={!isConnected || isSending}
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                    />

                    <button
                      type="submit"
                      disabled={
                        !messageInput.trim() ||
                        !isConnected ||
                        isSending
                      }
                      className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 transition"
                    >
                      {isSending ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <Send size={17} />
                      )}

                      <span className="hidden sm:inline">
                        Send
                      </span>
                    </button>
                  </div>

                  <p className="text-[10px] text-slate-400 mt-2">
                    Maximum 2000 characters
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

export default Chat
