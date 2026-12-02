
export type UserRole = 'admin' | 'member'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface AuthResponse {
  success: boolean
  message: string
  data: {
    user: AuthUser
  }
}
