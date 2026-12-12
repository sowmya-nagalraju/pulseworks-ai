import { getSessionToken } from './authSession'

export function createWorkspaceHeaders(
  workspaceId: string,
  json = false
): Headers {
  if (!workspaceId.trim()) {
    throw new Error('Select a workspace before making this request.')
  }

  const headers = new Headers({
    Accept: 'application/json',
    'X-Workspace-Id': workspaceId,
  })

  const token = getSessionToken()

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  if (json) {
    headers.set('Content-Type', 'application/json')
  }

  return headers
}