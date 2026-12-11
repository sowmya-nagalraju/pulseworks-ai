
import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  CirclePlus,
  Pencil,
  UserPlus,
  Trash2,
  Activity as ActivityIcon,
  Loader2,
} from 'lucide-react'

import socket from '../sockets/socket'
import {
  fetchActivities,
  type ActivityAction,
  type WorkspaceActivity,
} from '../services/activityApi'

const activityDetails: Record<
  ActivityAction,
  { title: string; icon: typeof CheckCircle2; color: string }
> = {
  task_created: {
    title: 'Task created',
    icon: CirclePlus,
    color: 'text-blue-600 bg-blue-50',
  },
  task_updated: {
    title: 'Task updated',
    icon: Pencil,
    color: 'text-violet-600 bg-violet-50',
  },
  task_assigned: {
    title: 'Task assigned',
    icon: UserPlus,
    color: 'text-amber-600 bg-amber-50',
  },
  task_completed: {
    title: 'Task completed',
    icon: CheckCircle2,
    color: 'text-emerald-600 bg-emerald-50',
  },
  task_deleted: {
    title: 'Task deleted',
    icon: Trash2,
    color: 'text-red-600 bg-red-50',
  },
}

function formatActivityTime(dateString: string): string {
  const date = new Date(dateString)

  if (Number.isNaN(date.getTime())) {
    return 'Recently'
  }

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function ActivityFeed() {
  const [activities, setActivities] = useState<WorkspaceActivity[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const loadActivities = useCallback(async () => {
    try {
      setError('')
      setIsLoading(true)

      const data = await fetchActivities()
      setActivities(data)
      setError('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load workspace activities.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    // Fetch the initial activity list without synchronously
    // invoking a state-updating callback from the effect.
    fetchActivities()
      .then((data) => {
        if (!cancelled) {
          setActivities(data)
          setError('')
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load workspace activities.'
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    const handleNewActivity = (activity: WorkspaceActivity) => {
      setActivities((currentActivities) => {
        const withoutDuplicate = currentActivities.filter(
          (item) => item.id !== activity.id
        )

        return [activity, ...withoutDuplicate].slice(0, 50)
      })
    }

    socket.on('activity:new', handleNewActivity)

    return () => {
      cancelled = true
      socket.off('activity:new', handleNewActivity)
    }
  }, [])

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="font-bold text-slate-900">
            Recent Activity
          </h2>

          <p className="text-xs text-slate-500 mt-1">
            Live workspace updates
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Live feed
        </span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 size={18} className="animate-spin" />
          Loading activities...
        </div>
      ) : error ? (
        <div className="text-sm text-red-600 bg-red-50 rounded-xl p-4">
          {error}

          <button
            type="button"
            onClick={() => void loadActivities()}
            className="block mt-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : activities.length === 0 ? (
        <div className="text-center py-10">
          <ActivityIcon
            size={28}
            className="mx-auto text-slate-300"
          />

          <p className="text-sm font-medium text-slate-600 mt-3">
            No workspace activity yet
          </p>

          <p className="text-xs text-slate-400 mt-1">
            Create or update a task to see activity here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {activities.map((activity) => {
            const details = activityDetails[activity.action]
            const Icon = details?.icon ?? ActivityIcon

            return (
              <div
                key={activity.id}
                className="flex gap-3"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center ${
                    details?.color ?? 'text-slate-600 bg-slate-100'
                  }`}
                >
                  <Icon size={18} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-slate-800">
                    {details?.title ?? 'Workspace activity'}
                  </h3>

                  <p className="text-xs text-slate-500 mt-1">
                    <span className="font-semibold text-slate-700">
                      {activity.actorName}
                    </span>{' '}
                    {details?.title.toLowerCase() ?? 'updated'}:{' '}
                    <span className="font-medium text-slate-700">
                      {activity.taskTitle}
                    </span>
                  </p>

                  <p className="text-[11px] text-slate-400 mt-2">
                    {formatActivityTime(activity.createdAt)}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default ActivityFeed
