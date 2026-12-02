
import type { AuthResponse, AuthUser } from '../types/auth'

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
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(options.body
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...options.headers,
    },
  })

  const result = await response.json()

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

  return result as T
}

export async function loginUser(
  email: string,
  password: string
): Promise<AuthUser> {
  const result = await authRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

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

  return result.data.user
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const result = await authRequest<AuthResponse>('/auth/me', {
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
}
