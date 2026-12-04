
import type {
  AuthResponse,
  AuthUser,
  CurrentUserResponse,
} from '../types/auth'

import {
  clearSessionToken,
  getSessionToken,
  setSessionToken,
} from './authSession'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

interface ApiErrorResponse {
  success: boolean
  message?: string
  errors?: Array<{
    field: string
    message: string
  }>
}

async function authRequest<T>(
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

  const result = await response.json() as T & {
    success: boolean
  }

  if (!response.ok || !result.success) {
    const errorResult = result as ApiErrorResponse

    const validationMessage = errorResult.errors
      ?.map((issue) => issue.message)
      .join(', ')

    throw new Error(
      validationMessage ||
        errorResult.message ||
        'Authentication request failed.'
    )
  }

  return result
}

export async function loginUser(
  email: string,
  password: string
): Promise<AuthUser> {
  const result = await authRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

  setSessionToken(result.data.token)

  return result.data.user
}

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  const result = await authRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  })

  setSessionToken(result.data.token)

  return result.data.user
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  if (!getSessionToken()) {
    throw new Error('No authenticated session found.')
  }

  const result = await authRequest<CurrentUserResponse>('/auth/me', {
    method: 'GET',
  })

  return result.data.user
}

export async function logoutUser(): Promise<void> {
  await authRequest<{ success: boolean; message: string }>(
    '/auth/logout',
    {
      method: 'POST',
    }
  )

  clearSessionToken()
}
