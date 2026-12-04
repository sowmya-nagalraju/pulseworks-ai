
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'

import type { AuthUser } from '../types/auth'

import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authApi'

import { clearSessionToken } from '../services/authSession'

interface AuthContextValue {
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (
    name: string,
    email: string,
    password: string
  ) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(
  undefined
)

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Restore this tab's independent authenticated session.
  useEffect(() => {
    let isMounted = true

    const restoreSession = async () => {
      try {
        const currentUser = await fetchCurrentUser()

        if (isMounted) {
          setUser(currentUser)
        }
      } catch {
        clearSessionToken()

        if (isMounted) {
          setUser(null)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void restoreSession()

    return () => {
      isMounted = false
    }
  }, [])

  const login = useCallback(
    async (email: string, password: string) => {
      const authenticatedUser = await loginUser(email, password)
      setUser(authenticatedUser)
    },
    []
  )

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const registeredUser = await registerUser(
        name,
        email,
        password
      )

      setUser(registeredUser)
    },
    []
  )

  const logout = useCallback(async () => {
    await logoutUser()
    setUser(null)
  }, [])

  const value: AuthContextValue = {
    user,
    isAuthenticated: user !== null,
    isLoading,
    login,
    register,
    logout,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error(
      'useAuth must be used inside an AuthProvider.'
    )
  }

  return context
}
