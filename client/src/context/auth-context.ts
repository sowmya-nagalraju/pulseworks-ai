
import { createContext } from 'react'

import type { AuthUser } from '../types/auth'

export interface AuthContextValue {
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

export const AuthContext = createContext<
  AuthContextValue | undefined
>(undefined)
