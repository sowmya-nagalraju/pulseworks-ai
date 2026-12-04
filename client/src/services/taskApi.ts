
import type {
  Task,
  TaskPriority,
  TaskStatus,
} from '../types/task'

import type { TaskAttachment } from './attachmentApi'
import { getSessionToken } from './authSession'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

interface BackendTask {
  _id: string
  title: string
  description: string
  priority: TaskPriority
  status: TaskStatus
  dueDate: string
  assigneeName?: string
  attachments: TaskAttachment[]
  createdAt: string
}

interface ApiResponse<T> {
  success: boolean
  message?: string
  data: T
}

export interface CreateTaskPayload {
  title: string
  description: string
  priority: TaskPriority
  status: TaskStatus
  dueDate: string
  assigneeName: string
}

function mapBackendTask(task: BackendTask): Task {
  return {
    id: task._id,
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate.slice(0, 10),
    assignedTo: task.assigneeName ?? '',
    createdAt: task.createdAt,
    attachments: task.attachments ?? [],
  }
}

async function request<T>(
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

  const result = (await response.json()) as ApiResponse<T>

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Task API request failed.')
  }

  return result.data
}

export async function fetchTasks(): Promise<Task[]> {
  const result = await request<BackendTask[]>('/tasks')

  return result.map(mapBackendTask)
}

export async function createTask(
  data: CreateTaskPayload
): Promise<Task> {
  const task = await request<BackendTask>('/tasks', {
    method: 'POST',
    body: JSON.stringify(data),
  })

  return mapBackendTask(task)
}

export async function updateTask(
  id: string,
  data: Partial<CreateTaskPayload>
): Promise<Task> {
  const task = await request<BackendTask>(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })

  return mapBackendTask(task)
}

export async function deleteTask(id: string): Promise<void> {
  await request<{ message: string }>(`/tasks/${id}`, {
    method: 'DELETE',
  })
}
