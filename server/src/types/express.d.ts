
import type { AuthenticatedUser } from './auth.js'
import type { IWorkspace } from '../models/Workspace.js'
import type { IWorkspaceMembership } from '../models/WorkspaceMembership.js'

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
      sessionId?: string
      workspace?: IWorkspace
      workspaceMembership?: IWorkspaceMembership
    }
  }
}

export {}
