
import { getSessionToken } from './authSession'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000/api'

export type ActivityAction =
  | 'task_created'
  | 'task_updated'
  | 'task_assigned'
  | 'task_completed'
  | 'task_deleted'

export interface WorkspaceActivity {
  id: string
  actorId: string
  actorName: string
  action: ActivityAction
  taskId: string
  taskTitle: string
  createdAt: string
}

interface ActivityApiResponse {
  success: boolean
  message?: string
  data: WorkspaceActivity[]
}

export async function fetchActivities(): Promise<WorkspaceActivity[]> {
  const headers = new Headers({
    Accept: 'application/json',
  })

  const token = getSessionToken()

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}/activities`, {
    method: 'GET',
    credentials: 'omit',
    headers,
  })

  const result =
    (await response.json()) as ActivityApiResponse

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Unable to load workspace activities.'
    )
  }

  return result.data
}
