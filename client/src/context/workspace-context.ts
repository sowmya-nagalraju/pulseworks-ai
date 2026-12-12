
import { createContext } from 'react'

import type { Workspace } from '../services/workspaceApi'

export interface WorkspaceContextValue {
  workspaces: Workspace[]
  selectedWorkspace: Workspace | null
  isLoading: boolean
  error: string
  selectWorkspace: (workspaceId: string) => void
  createNewWorkspace: (name: string) => Promise<void>
  refreshWorkspaces: () => Promise<void>
}

export const WorkspaceContext = createContext<
  WorkspaceContextValue | undefined
>(undefined)
