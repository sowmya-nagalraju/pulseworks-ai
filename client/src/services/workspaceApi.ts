
import { getSessionToken } from './authSession'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000/api'

export interface Workspace {
  id: string
  name: string
  createdBy: string
  status: 'active' | 'archived'
  membershipRole: 'owner' | 'admin' | 'member'
  createdAt: string
  updatedAt: string
}

interface BackendWorkspace {
  _id: string
  name: string
  createdBy: string
  status: 'active' | 'archived'
  membershipRole: 'owner' | 'admin' | 'member'
  createdAt: string
  updatedAt: string
}

interface WorkspaceResponse {
  success: boolean
  message?: string
  data: BackendWorkspace[]
}

interface CreateWorkspaceResponse {
  success: boolean
  message?: string
  data: {
    workspace: Omit<BackendWorkspace, 'membershipRole'>
    membership: {
      role: 'owner' | 'admin' | 'member'
      status: 'active' | 'suspended'
    }
  }
}

function mapWorkspace(
  workspace: BackendWorkspace
): Workspace {
  return {
    id: workspace._id,
    name: workspace.name,
    createdBy: workspace.createdBy,
    status: workspace.status,
    membershipRole: workspace.membershipRole,
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  }
}

async function workspaceRequest<T>(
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

  const result = await response.json() as {
    success: boolean
    message?: string
  } & Record<string, unknown>

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Workspace request failed.'
    )
  }

  return result as T
}

export async function fetchWorkspaces(): Promise<Workspace[]> {
  const result = await workspaceRequest<WorkspaceResponse>(
    '/workspaces'
  )

  return result.data.map(mapWorkspace)
}

export async function createWorkspace(
  name: string
): Promise<Workspace> {
  const result =
    await workspaceRequest<CreateWorkspaceResponse>(
      '/workspaces',
      {
        method: 'POST',
        body: JSON.stringify({ name }),
      }
    )

  return {
    id: result.data.workspace._id,
    name: result.data.workspace.name,
    createdBy: result.data.workspace.createdBy,
    status: result.data.workspace.status,
    membershipRole: result.data.membership.role,
    createdAt: result.data.workspace.createdAt,
    updatedAt: result.data.workspace.updatedAt,
  }
}
