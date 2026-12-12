
import { useEffect, useState } from 'react'

import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import SystemBanner from './components/SystemBanner'
import SocketConnection from './components/SocketConnection'

import Dashboard from './pages/Dashboard'
import Tasks from './pages/Tasks'
import Analytics from './pages/Analytics'
import Settings from './pages/Settings'
import Chat from './pages/Chat'
import Login from './pages/Login'
import Register from './pages/Register'

import { useAuth } from './context/useAuth'
import { useWorkspace } from './context/useWorkspace'

import {
  fetchTasks,
  createTask,
  updateTask,
  deleteTask,
} from './services/taskApi'

import type { Task, TaskAttachment } from './types/task'
import type { CreateTaskPayload } from './services/taskApi'

function App() {
  const {
    user,
    isLoading: isAuthLoading,
    logout,
  } = useAuth()

  const {
    selectedWorkspace,
    isLoading: isWorkspaceLoading,
    error: workspaceError,
    createNewWorkspace,
  } = useWorkspace()

  const workspaceId = selectedWorkspace?.id ?? ''

  const [showRegister, setShowRegister] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activePage, setActivePage] = useState('Dashboard')
  const [openCreateForm, setOpenCreateForm] = useState(false)

  const [tasks, setTasks] = useState<Task[]>([])
  const [isLoadingTasks, setIsLoadingTasks] = useState(true)
  const [apiError, setApiError] = useState('')

  const [workspaceName, setWorkspaceName] = useState('')
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false)
  const [workspaceCreationError, setWorkspaceCreationError] =
    useState('')

  // Load tasks whenever the authenticated user or selected workspace changes.
  useEffect(() => {
    if (isAuthLoading || isWorkspaceLoading) {
      return
    }

    if (!user) {
      setTasks([])
      setIsLoadingTasks(false)
      setApiError('')
      return
    }

    if (!workspaceId) {
      setTasks([])
      setIsLoadingTasks(false)
      setApiError(
        workspaceError ||
        'No workspace is available. Create or join a workspace first.'
      )
      return
    }

    let cancelled = false

    const loadTasks = async () => {
      try {
        setTasks([])
        setIsLoadingTasks(true)
        setApiError('')

        const fetchedTasks = await fetchTasks(workspaceId)

        if (!cancelled) {
          setTasks(fetchedTasks)
        }
      } catch (error) {
        if (!cancelled) {
          setApiError(
            error instanceof Error
              ? error.message
              : 'Unable to load tasks from the server.'
          )
        }
      } finally {
        if (!cancelled) {
          setIsLoadingTasks(false)
        }
      }
    }

    void loadTasks()

    return () => {
      cancelled = true
    }
  }, [
    user,
    isAuthLoading,
    isWorkspaceLoading,
    workspaceId,
    workspaceError,
  ])

  const handleLogout = async (): Promise<void> => {
    await logout()

    setTasks([])
    setIsLoadingTasks(false)
    setApiError('')
    setActivePage('Dashboard')
    setOpenCreateForm(false)
    setSidebarOpen(false)
    setShowRegister(false)
    setWorkspaceName('')
    setWorkspaceCreationError('')
  }

  const handleCreateWorkspace = async (
    event: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault()

    const normalizedName = workspaceName.trim()

    if (normalizedName.length < 2 || normalizedName.length > 80) {
      setWorkspaceCreationError(
        'Workspace name must contain 2 to 80 characters.'
      )
      return
    }

    try {
      setIsCreatingWorkspace(true)
      setWorkspaceCreationError('')

      await createNewWorkspace(normalizedName)

      setWorkspaceName('')
      setApiError('')
      setTasks([])
    } catch (error) {
      setWorkspaceCreationError(
        error instanceof Error
          ? error.message
          : 'Unable to create your workspace. Please try again.'
      )
    } finally {
      setIsCreatingWorkspace(false)
    }
  }

  const handleCreateNew = () => {
    setActivePage('My Tasks')
    setOpenCreateForm(true)
  }

  // Create or update a task in the currently selected workspace.
  const handleSaveTask = async (task: Task): Promise<void> => {
    if (!workspaceId) {
      throw new Error('Select a workspace before saving a task.')
    }

    const payload: CreateTaskPayload = {
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate,
      assigneeName: task.assignedTo,
    }

    const savedTask = task.id
      ? await updateTask(workspaceId, task.id, payload)
      : await createTask(workspaceId, payload)

    setTasks((currentTasks) => {
      const alreadyExists = currentTasks.some(
        (currentTask) => currentTask.id === savedTask.id
      )

      if (alreadyExists) {
        return currentTasks.map((currentTask) =>
          currentTask.id === savedTask.id
            ? savedTask
            : currentTask
        )
      }

      return [savedTask, ...currentTasks]
    })

    setApiError('')
  }

  // Update task status in the selected workspace.
  const handleStatusChange = async (
    id: string,
    status: Task['status']
  ): Promise<void> => {
    if (!workspaceId) {
      setApiError('Select a workspace before updating a task.')
      return
    }

    try {
      const updatedTask = await updateTask(
        workspaceId,
        id,
        { status }
      )

      setTasks((currentTasks) =>
        currentTasks.map((task) =>
          task.id === id ? updatedTask : task
        )
      )

      setApiError('')
    } catch (error) {
      setApiError(
        error instanceof Error
          ? error.message
          : 'Unable to update task status.'
      )
    }
  }

  // Delete a task from the selected workspace.
  const handleDeleteTask = async (id: string): Promise<void> => {
    if (!workspaceId) {
      setApiError('Select a workspace before deleting a task.')
      return
    }

    try {
      await deleteTask(workspaceId, id)

      setTasks((currentTasks) =>
        currentTasks.filter((task) => task.id !== id)
      )

      setApiError('')
    } catch (error) {
      setApiError(
        error instanceof Error
          ? error.message
          : 'Unable to delete task.'
      )
    }
  }

  // Update local task state after an attachment is uploaded.
  const handleAttachmentUploaded = (
    taskId: string,
    attachment: TaskAttachment
  ) => {
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              attachments: [
                ...(task.attachments ?? []),
                attachment,
              ],
            }
          : task
      )
    )
  }

  const renderPage = () => {
    switch (activePage) {
      case 'Dashboard':
        return <Dashboard onCreateNew={handleCreateNew} />

      case 'My Tasks':
        if (isLoadingTasks || isWorkspaceLoading) {
          return (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-600">
                Loading workspace tasks...
              </p>
            </div>
          )
        }

        if (apiError && tasks.length === 0) {
          return (
            <div className="rounded-2xl border border-red-200 bg-white p-8 text-center">
              <p className="font-semibold text-red-600">
                Unable to load tasks
              </p>

              <p className="mt-2 text-sm text-slate-500">
                {apiError}
              </p>

              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Retry
              </button>
            </div>
          )
        }

        return (
          <Tasks
            tasks={tasks}
            workspaceId={workspaceId}
            onSaveTask={handleSaveTask}
            onStatusChange={handleStatusChange}
            onDelete={handleDeleteTask}
            onAttachmentUploaded={handleAttachmentUploaded}
            openCreateForm={openCreateForm}
            onCreateFormOpened={() => setOpenCreateForm(false)}
          />
        )

      case 'Chat':
        return <Chat />

      case 'Analytics':
        return <Analytics />

      case 'Settings':
        return <Settings />

      default:
        return (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-2xl font-bold text-slate-900">
              {activePage}
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              This workspace module is planned for a future development phase.
            </p>
          </section>
        )
    }
  }

  // Wait until the authentication provider checks the existing session.
  if (isAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1426]">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-600 border-t-indigo-500" />

          <p className="mt-5 text-sm font-medium text-slate-300">
            Restoring your secure session...
          </p>
        </div>
      </div>
    )
  }

  // Show authentication pages when no valid session exists.
  if (!user) {
    return showRegister ? (
      <Register
        onShowLogin={() => setShowRegister(false)}
      />
    ) : (
      <Login
        onShowRegister={() => setShowRegister(true)}
      />
    )
  }

  // Wait for the authenticated user's workspace list.
  if (isWorkspaceLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1426] px-5">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-600 border-t-indigo-500" />

          <p className="mt-5 text-sm font-medium text-slate-300">
            Loading your workspaces...
          </p>
        </div>
      </div>
    )
  }

  // First-time workspace setup for authenticated users.
  if (!selectedWorkspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1426] px-5 py-12">
        <div className="w-full max-w-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-400/30 bg-indigo-500/10">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="h-8 w-8 text-indigo-300"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 7.5 12 3l8.25 4.5v9L12 21l-8.25-4.5v-9Z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m3.75 7.5 8.25 4.5 8.25-4.5M12 12v9"
                />
              </svg>
            </div>

            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-indigo-300">
              PulseWorks AI
            </p>

            <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Set up your workspace
            </h1>

            <p className="mx-auto mt-3 max-w-md text-base leading-7 text-slate-400">
              Create a workspace to organize tasks, collaborate with
              your team, and use your AI-powered tools.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-700 bg-[#111E33] p-6 shadow-2xl sm:p-9">
            {workspaceError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm leading-6 text-amber-200"
              >
                {workspaceError}
              </div>
            )}

            <div className="mb-6">
              <h2 className="text-xl font-semibold text-white">
                Create your first workspace
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-400">
                You will become its owner and can invite teammates
                after setup.
              </p>
            </div>

            <form
              onSubmit={handleCreateWorkspace}
              className="space-y-5"
            >
              <div>
                <label
                  htmlFor="workspace-name"
                  className="mb-2 block text-sm font-medium text-slate-200"
                >
                  Workspace name
                </label>

                <input
                  id="workspace-name"
                  name="workspaceName"
                  type="text"
                  value={workspaceName}
                  onChange={(event) => {
                    setWorkspaceName(event.target.value)
                    setWorkspaceCreationError('')
                  }}
                  placeholder="e.g. My Team Workspace"
                  minLength={2}
                  maxLength={80}
                  required
                  disabled={isCreatingWorkspace}
                  autoFocus
                  className="w-full rounded-xl border border-slate-600 bg-[#0B1426] px-4 py-3.5 text-base text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                />

                <p className="mt-2 text-xs text-slate-500">
                  Choose a name between 2 and 80 characters.
                </p>
              </div>

              {workspaceCreationError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-300"
                >
                  {workspaceCreationError}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  isCreatingWorkspace ||
                  workspaceName.trim().length < 2 ||
                  workspaceName.trim().length > 80
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-[#111E33] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCreatingWorkspace ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Creating workspace...
                  </>
                ) : (
                  'Create workspace'
                )}
              </button>
            </form>

            <div className="mt-7 border-t border-slate-700 pt-5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                disabled={isCreatingWorkspace}
                className="w-full rounded-xl border border-slate-600 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-400 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Retry loading workspaces
              </button>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            Signed in as {user.email}
          </p>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mx-auto mt-3 block text-sm font-medium text-slate-400 transition hover:text-white"
          >
            Sign out
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SocketConnection />

      <Navbar
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex">
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          activeItem={activePage}
          onNavigate={(page) => {
            setActivePage(page)
            setSidebarOpen(false)
          }}
        />

        <main className="min-w-0 flex-1 px-4 py-8 md:px-8">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="mb-6 rounded-lg bg-[#101B31] px-4 py-2 text-sm text-white md:hidden"
          >
            Open Workspace Menu
          </button>

          <div className="mb-8">
            <SystemBanner />
          </div>

          {apiError && tasks.length > 0 && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {apiError}
            </div>
          )}

          {renderPage()}
        </main>
      </div>
    </div>
  )
}

export default App
