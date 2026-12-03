
import {
  Search,
  Trash2,
  Pencil,
  CalendarDays,
  ImagePlus,
  ExternalLink,
  Sparkles,
  Loader2,
  X,
} from 'lucide-react'

import { useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'

import type {
  Task,
  TaskStatus,
  TaskAttachment,
} from '../types/task'

import { uploadTaskAttachment } from '../services/attachmentApi'
import { summarizeTask } from '../services/aiApi'

interface TaskListProps {
  tasks: Task[]
  onStatusChange: (id: string, status: TaskStatus) => void
  onDelete: (id: string) => void
  onEdit: (task: Task) => void
  onAttachmentUploaded: (
    taskId: string,
    attachment: TaskAttachment
  ) => void
}

function TaskList({
  tasks,
  onStatusChange,
  onDelete,
  onEdit,
  onAttachmentUploaded,
}: TaskListProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')

  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null)
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({})

  const [summarizingTaskId, setSummarizingTaskId] = useState<string | null>(null)
  const [summaries, setSummaries] = useState<Record<string, string>>({})
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({})

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch =
        task.title.toLowerCase().includes(search.toLowerCase()) ||
        task.assignedTo.toLowerCase().includes(search.toLowerCase())

      const matchesStatus =
        statusFilter === 'All' || task.status === statusFilter

      const matchesPriority =
        priorityFilter === 'All' || task.priority === priorityFilter

      return matchesSearch && matchesStatus && matchesPriority
    })
  }, [tasks, search, statusFilter, priorityFilter])

  const priorityStyle: Record<string, string> = {
    Low: 'bg-slate-100 text-slate-600',
    Medium: 'bg-amber-50 text-amber-700',
    High: 'bg-red-50 text-red-600',
  }

  const handleSummarize = async (taskId: string) => {
    if (summarizingTaskId !== null) return

    try {
      setSummarizingTaskId(taskId)

      setSummaryErrors((current) => ({
        ...current,
        [taskId]: '',
      }))

      const result = await summarizeTask(taskId)

      setSummaries((current) => ({
        ...current,
        [taskId]: result.summary,
      }))
    } catch (error) {
      setSummaryErrors((current) => ({
        ...current,
        [taskId]:
          error instanceof Error
            ? error.message
            : 'Unable to generate the AI summary. Please try again.',
      }))
    } finally {
      setSummarizingTaskId(null)
    }
  }

  const handleFileChange = async (
    taskId: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0]

    if (!file) return

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
    ]

    if (!allowedTypes.includes(file.type)) {
      setUploadErrors((current) => ({
        ...current,
        [taskId]: 'Only JPEG, PNG, WEBP, and GIF images are allowed.',
      }))
      event.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadErrors((current) => ({
        ...current,
        [taskId]: 'Image size must not exceed 5 MB.',
      }))
      event.target.value = ''
      return
    }

    try {
      setUploadingTaskId(taskId)

      setUploadErrors((current) => ({
        ...current,
        [taskId]: '',
      }))

      const attachment = await uploadTaskAttachment(taskId, file)

      onAttachmentUploaded(taskId, attachment)
    } catch (error) {
      setUploadErrors((current) => ({
        ...current,
        [taskId]:
          error instanceof Error
            ? error.message
            : 'Image upload failed. Please try again.',
      }))
    } finally {
      setUploadingTaskId(null)
      event.target.value = ''
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-5 lg:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tasks or assignees..."
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="All">All statuses</option>
          <option value="Todo">To Do</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="All">All priorities</option>
          <option value="Low">Low priority</option>
          <option value="Medium">Medium priority</option>
          <option value="High">High priority</option>
        </select>
      </div>

      <div className="divide-y divide-slate-100">
        {filteredTasks.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-semibold text-slate-700">No tasks found</p>
            <p className="mt-1 text-sm text-slate-400">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          filteredTasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-col gap-4 p-5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-slate-900">
                    {task.title}
                  </h3>

                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${priorityStyle[task.priority]}`}
                  >
                    {task.priority}
                  </span>
                </div>

                {task.description && (
                  <p className="mt-1 text-sm text-slate-500">
                    {task.description}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span>Assigned to: {task.assignedTo}</span>

                  <span className="flex items-center gap-1">
                    <CalendarDays size={13} />
                    {task.dueDate}
                  </span>
                </div>

                {/* AI Task Summary */}
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void handleSummarize(task.id)}
                    disabled={summarizingTaskId !== null}
                    className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {summarizingTaskId === task.id ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Sparkles size={15} />
                    )}

                    {summarizingTaskId === task.id
                      ? 'Generating summary...'
                      : 'Summarize with AI'}
                  </button>

                  {summaryErrors[task.id] && (
                    <p
                      role="alert"
                      className="mt-2 text-xs text-red-600"
                    >
                      {summaryErrors[task.id]}
                    </p>
                  )}

                  {summaries[task.id] && (
                    <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-violet-800">
                          <Sparkles size={16} />
                          AI Task Summary
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setSummaries((current) => {
                              const updated = { ...current }
                              delete updated[task.id]
                              return updated
                            })
                          }
                          aria-label="Close AI summary"
                          className="rounded-md p-1 text-violet-600 hover:bg-violet-100"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                        {summaries[task.id]}
                      </p>

                      <p className="mt-3 text-xs text-violet-500">
                        AI-generated content. Review before acting on it.
                      </p>
                    </div>
                  )}
                </div>

                {/* Existing attachments */}
                {task.attachments && task.attachments.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      Attachments ({task.attachments.length})
                    </p>

                    <div className="flex flex-wrap gap-3">
                      {task.attachments.map((attachment) => (
                        <a
                          key={attachment.publicId}
                          href={attachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50"
                        >
                          <ImagePlus size={14} />
                          <span className="max-w-40 truncate">
                            {attachment.originalName}
                          </span>
                          <ExternalLink size={12} />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Upload control */}
                <div className="mt-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100">
                    <ImagePlus size={15} />

                    {uploadingTaskId === task.id
                      ? 'Uploading...'
                      : 'Add Image'}

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={uploadingTaskId !== null}
                      onChange={(event) =>
                        void handleFileChange(task.id, event)
                      }
                      className="hidden"
                    />
                  </label>

                  <p className="mt-1 text-xs text-slate-400">
                    JPEG, PNG, WEBP or GIF · Maximum 5 MB
                  </p>

                  {uploadErrors[task.id] && (
                    <p
                      role="alert"
                      className="mt-2 text-xs text-red-600"
                    >
                      {uploadErrors[task.id]}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={task.status}
                  onChange={(event) =>
                    onStatusChange(
                      task.id,
                      event.target.value as TaskStatus
                    )
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                  aria-label={`Status for ${task.title}`}
                >
                  <option value="Todo">To Do</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>

                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  title="Edit task"
                  aria-label={`Edit ${task.title}`}
                  className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <Pencil size={16} />
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(task.id)}
                  title="Delete task"
                  aria-label={`Delete ${task.title}`}
                  className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default TaskList
