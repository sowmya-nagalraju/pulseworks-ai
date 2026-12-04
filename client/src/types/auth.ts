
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
    token: string
    expiresAt: string
    user: AuthUser
  }
}

export interface CurrentUserResponse {
  success: boolean
  data: {
    user: AuthUser
  }
}
