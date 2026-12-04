
import { getSessionToken } from './authSession'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

interface ApiResponse<T> {
  success: boolean
  message?: string
  data: T
}

export interface TaskSummaryResponse {
  taskId: string
  summary: string
  model: string
}

export async function summarizeTask(
  taskId: string
): Promise<TaskSummaryResponse> {
  const headers = new Headers({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  })

  const token = getSessionToken()

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(
    `${API_BASE_URL}/ai/summarize-task`,
    {
      method: 'POST',
      credentials: 'omit',
      headers,
      body: JSON.stringify({ taskId }),
    }
  )

  const result =
    await response.json() as ApiResponse<TaskSummaryResponse>

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Unable to generate the AI summary.'
    )
  }

  return result.data
}
