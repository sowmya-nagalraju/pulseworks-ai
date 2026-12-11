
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

  const [showRegister, setShowRegister] = useState(false)

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activePage, setActivePage] = useState('Dashboard')
  const [openCreateForm, setOpenCreateForm] = useState(false)

  const [tasks, setTasks] = useState<Task[]>([])
  const [isLoadingTasks, setIsLoadingTasks] = useState(true)
  const [apiError, setApiError] = useState('')

  // Load tasks after the authenticated session has been restored.
  useEffect(() => {
    if (isAuthLoading || !user) {
      return
    }

    let cancelled = false

    const loadTasks = async () => {
      try {
        setIsLoadingTasks(true)
        setApiError('')

        const fetchedTasks = await fetchTasks()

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
  }, [user, isAuthLoading])

  // Clear local task data after logout.
  const handleLogout = async (): Promise<void> => {
    await logout()

    setTasks([])
    setIsLoadingTasks(false)
    setApiError('')
    setActivePage('Dashboard')
    setOpenCreateForm(false)
    setSidebarOpen(false)
    setShowRegister(false)
  }

  const handleCreateNew = () => {
    setActivePage('My Tasks')
    setOpenCreateForm(true)
  }

  // Create a new task or update an existing task.
  const handleSaveTask = async (task: Task): Promise<void> => {
    const payload: CreateTaskPayload = {
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate,
      assigneeName: task.assignedTo,
    }

    let savedTask: Task

    if (task.id) {
      savedTask = await updateTask(task.id, payload)
    } else {
      savedTask = await createTask(payload)
    }

    setTasks((currentTasks) => {
      const alreadyExists = currentTasks.some(
        (currentTask) => currentTask.id === savedTask.id
      )

      if (alreadyExists) {
        return currentTasks.map((currentTask) =>
          currentTask.id === savedTask.id ? savedTask : currentTask
        )
      }

      return [savedTask, ...currentTasks]
    })

    setApiError('')
  }

  // Update task status in MongoDB.
  const handleStatusChange = async (
    id: string,
    status: Task['status']
  ): Promise<void> => {
    try {
      const updatedTask = await updateTask(id, { status })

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

  // Delete a task from MongoDB.
  const handleDeleteTask = async (id: string): Promise<void> => {
    try {
      await deleteTask(id)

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
        if (isLoadingTasks) {
          return (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-600">
                Loading tasks from the server...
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

  // Wait until the authentication provider checks the existing cookie.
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

  // Render the authenticated workspace.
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
