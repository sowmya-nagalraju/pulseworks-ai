
import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react'

import { useAuth } from './useAuth'

import {
  createWorkspace,
  fetchWorkspaces,
  type Workspace,
} from '../services/workspaceApi'

import {
  WorkspaceContext,
  type WorkspaceContextValue,
} from './workspace-context'

interface WorkspaceProviderProps {
  children: ReactNode
}

export function WorkspaceProvider({
  children,
}: WorkspaceProviderProps) {
  const { user, isLoading: isAuthLoading } = useAuth()

  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [selectedWorkspace, setSelectedWorkspace] =
    useState<Workspace | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const refreshWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([])
      setSelectedWorkspace(null)
      return
    }

    const fetchedWorkspaces = await fetchWorkspaces()

    setWorkspaces(fetchedWorkspaces)

    setSelectedWorkspace((current) => {
      if (!current) {
        return fetchedWorkspaces[0] ?? null
      }

      return (
        fetchedWorkspaces.find(
          (workspace) => workspace.id === current.id
        ) ?? fetchedWorkspaces[0] ?? null
      )
    })
  }, [user])

  useEffect(() => {
    if (isAuthLoading) {
      return
    }

    if (!user) {
      setWorkspaces([])
      setSelectedWorkspace(null)
      setError('')
      setIsLoading(false)
      return
    }

    let cancelled = false

    const loadWorkspaces = async () => {
      try {
        setIsLoading(true)
        setError('')

        const fetchedWorkspaces = await fetchWorkspaces()

        if (!cancelled) {
          setWorkspaces(fetchedWorkspaces)
          setSelectedWorkspace(
            fetchedWorkspaces[0] ?? null
          )
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load workspaces.'
          )
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadWorkspaces()

    return () => {
      cancelled = true
    }
  }, [user, isAuthLoading])

  const selectWorkspace = useCallback(
    (workspaceId: string) => {
      const workspace = workspaces.find(
        (item) => item.id === workspaceId
      )

      if (workspace) {
        setSelectedWorkspace(workspace)
        setError('')
      }
    },
    [workspaces]
  )

  const createNewWorkspace = useCallback(
    async (name: string) => {
      setError('')

      try {
        const workspace = await createWorkspace(name)

        setWorkspaces((current) => [
          workspace,
          ...current,
        ])

        setSelectedWorkspace(workspace)
      } catch (requestError) {
        const message =
          requestError instanceof Error
            ? requestError.message
            : 'Unable to create workspace.'

        setError(message)
        throw requestError
      }
    },
    []
  )

  const value: WorkspaceContextValue = {
    workspaces,
    selectedWorkspace,
    isLoading,
    error,
    selectWorkspace,
    createNewWorkspace,
    refreshWorkspaces,
  }

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  )
}
