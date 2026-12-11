
import { useEffect } from 'react'

import { useAuth } from '../context/useAuth'
import socket, {
  setSocketAuthentication,
} from '../sockets/socket'

function SocketConnection() {
  const { user, isLoading } = useAuth()
  const userId = user?.id

  useEffect(() => {
    if (isLoading || !userId) {
      socket.disconnect()
      return
    }

    const hasSession = setSocketAuthentication()

    if (!hasSession) {
      socket.disconnect()
      return
    }

    const handleConnect = () => {
      console.log('[Socket.IO] Connected:', socket.id)
    }

    const handleDisconnect = (reason: string) => {
      console.log('[Socket.IO] Disconnected:', reason)
    }

    const handleConnectError = (error: Error) => {
      console.error(
        '[Socket.IO] Connection failed:',
        error.message
      )
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)

    socket.connect()

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)

      socket.disconnect()
    }
  }, [userId, isLoading])

  return null
}

export default SocketConnection
