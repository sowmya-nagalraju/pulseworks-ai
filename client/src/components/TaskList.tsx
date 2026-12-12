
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
  FileText,
  Upload,
  MessageCircle,
  Send,
  CheckCircle2,
} from 'lucide-react'

import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'

import type {
  Task,
  TaskStatus,
  TaskAttachment,
} from '../types/task'

import { uploadTaskAttachment } from '../services/attachmentApi'
import { summarizeTask } from '../services/aiApi'
import {
  uploadTaskDocument,
  askDocumentQuestion,
  getTaskDocuments,
} from '../services/documentApi'

import type {
  UploadedDocument,
  AskDocumentResponse,
} from '../services/documentApi'

interface TaskListProps {
  tasks: Task[]
  workspaceId: string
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
  workspaceId,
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

  const [documentUploadingTaskId, setDocumentUploadingTaskId] =
    useState<string | null>(null)

  const [documentsByTask, setDocumentsByTask] =
    useState<Record<string, UploadedDocument[]>>({})

  const [documentUploadErrors, setDocumentUploadErrors] =
    useState<Record<string, string>>({})

  useEffect(() => {
  if (!workspaceId || tasks.length === 0) {
    setDocumentsByTask({})
    return
  }

  let cancelled = false

  const loadDocuments = async () => {
    const results = await Promise.all(
      tasks.map(async (task) => {
        try {
          const documents = await getTaskDocuments(
            task.id,
            workspaceId
          )

          return {
            taskId: task.id,
            documents,
            error: null as string | null,
          }
        } catch (error) {
          return {
            taskId: task.id,
            documents: null,
            error:
              error instanceof Error
                ? error.message
                : 'Unable to load document history.',
          }
        }
      })
    )

    if (cancelled) return

    setDocumentsByTask((current) => {
      const updated = { ...current }

      results.forEach((result) => {
        if (result.documents !== null) {
          updated[result.taskId] = result.documents
        }
      })

      return updated
    })

    setDocumentUploadErrors((current) => {
      const updated = { ...current }

      results.forEach((result) => {
        if (result.error) {
          updated[result.taskId] = result.error
        } else {
          delete updated[result.taskId]
        }
      })

      return updated
    })
  }

  void loadDocuments()

  return () => {
    cancelled = true
  }
}, [tasks, workspaceId])

  const [questionsByTask, setQuestionsByTask] =
    useState<Record<string, string>>({})

  const [askingTaskId, setAskingTaskId] = useState<string | null>(null)

  const [answersByTask, setAnswersByTask] =
    useState<Record<string, AskDocumentResponse>>({})

  const [questionErrors, setQuestionErrors] =
    useState<Record<string, string>>({})

  const [documentServiceUnavailable, setDocumentServiceUnavailable] =
    useState<Record<string, boolean>>({})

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
    if (!workspaceId) {
      setSummaryErrors((current) => ({
        ...current,
        [taskId]: 'Select a workspace before generating a summary.',
      }))
      return
    }

    if (summarizingTaskId !== null) return

    try {
      setSummarizingTaskId(taskId)

      setSummaryErrors((current) => ({
        ...current,
        [taskId]: '',
      }))

      const result = await summarizeTask(workspaceId, taskId)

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

    if (!workspaceId) {
      setUploadErrors((current) => ({
        ...current,
        [taskId]: 'Select a workspace before uploading an image.',
      }))
      event.target.value = ''
      return
    }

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

      const attachment = await uploadTaskAttachment(
        workspaceId,
        taskId,
        file
      )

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

  const handleDocumentUpload = async (
    taskId: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0]

    if (!file) return

    if (!workspaceId) {
      setDocumentUploadErrors((current) => ({
        ...current,
        [taskId]: 'Select a workspace before uploading a document.',
      }))
      event.target.value = ''
      return
    }

    const extension = file.name.split('.').pop()?.toLowerCase()
    const allowedExtensions = ['pdf', 'docx', 'txt']

    if (!extension || !allowedExtensions.includes(extension)) {
      setDocumentUploadErrors((current) => ({
        ...current,
        [taskId]: 'Only PDF, DOCX, and TXT documents are allowed.',
      }))
      event.target.value = ''
      return
    }

    if (file.size === 0) {
      setDocumentUploadErrors((current) => ({
        ...current,
        [taskId]: 'The selected document is empty.',
      }))
      event.target.value = ''
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setDocumentUploadErrors((current) => ({
        ...current,
        [taskId]: 'Document size must not exceed 10 MB.',
      }))
      event.target.value = ''
      return
    }

    try {
      setDocumentUploadingTaskId(taskId)

      setDocumentUploadErrors((current) => ({
        ...current,
        [taskId]: '',
      }))

      const document = await uploadTaskDocument(
        workspaceId,
        taskId,
        file
      )

      setDocumentsByTask((current) => ({
        ...current,
        [taskId]: [
          ...(current[taskId] ?? []),
          document,
        ],
      }))

      setDocumentServiceUnavailable((current) => ({
        ...current,
        [taskId]: false,
      }))
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Document upload failed. Please try again.'
if (
  message.includes('temporarily unavailable') ||
  message.includes('document search') ||
  message.includes('embedding service')
) {
        setDocumentServiceUnavailable((current) => ({
          ...current,
          [taskId]: true,
        }))
      }

      setDocumentUploadErrors((current) => ({
        ...current,
        [taskId]: message,
      }))
    } finally {
      setDocumentUploadingTaskId(null)
      event.target.value = ''
    }
  }

  const handleAskDocument = async (taskId: string) => {
    if (!workspaceId) {
      setQuestionErrors((current) => ({
        ...current,
        [taskId]: 'Select a workspace before asking a question.',
      }))
      return
    }

    if (askingTaskId !== null) return

    const question = (questionsByTask[taskId] ?? '').trim()

    if (!question) {
      setQuestionErrors((current) => ({
        ...current,
        [taskId]: 'Enter a question about your documents.',
      }))
      return
    }

    try {
      setAskingTaskId(taskId)

      setQuestionErrors((current) => ({
        ...current,
        [taskId]: '',
      }))

      const result = await askDocumentQuestion(
        workspaceId,
        taskId,
        question
      )

      setAnswersByTask((current) => ({
        ...current,
        [taskId]: result,
      }))
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to answer your question. Please try again.'

if (
  message.includes('temporarily unavailable') ||
  message.includes('document search') ||
  message.includes('embedding service')
) {
        setDocumentServiceUnavailable((current) => ({
          ...current,
          [taskId]: true,
        }))
      }

      setQuestionErrors((current) => ({
        ...current,
        [taskId]: message,
      }))
    } finally {
      setAskingTaskId(null)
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
                    <p role="alert" className="mt-2 text-xs text-red-600">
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

                {task.attachments && task.attachments.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      Image Attachments ({task.attachments.length})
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
                    <p role="alert" className="mt-2 text-xs text-red-600">
                      {uploadErrors[task.id]}
                    </p>
                  )}
                </div>

                <section className="mt-5 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText size={18} className="text-teal-700" />

                    <h4 className="text-sm font-semibold text-teal-900">
                      Ask Questions on Documents
                    </h4>
                  </div>

                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Upload a document and ask questions about its contents.
                    Answers are supported by retrieved document excerpts.
                  </p>

                  {documentServiceUnavailable[task.id] && (
                    <div
                      role="status"
                      className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3"
                    >
                      <p className="text-sm font-semibold text-amber-900">
                        Document search temporarily unavailable
                      </p>

                      <p className="mt-1 text-xs leading-5 text-amber-800">
The document processing or search service is temporarily unavailable. Please retry later.
                      </p>
                    </div>
                  )}

                  <div className="mt-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-50">
                      {documentUploadingTaskId === task.id ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Upload size={15} />
                      )}

                      {documentUploadingTaskId === task.id
                        ? 'Uploading and indexing...'
                        : 'Upload Document'}

                      <input
                        type="file"
                        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                        disabled={documentUploadingTaskId !== null}
                        onChange={(event) =>
                          void handleDocumentUpload(task.id, event)
                        }
                        className="hidden"
                      />
                    </label>

                    <p className="mt-1 text-xs text-slate-400">
                      PDF, DOCX or TXT · Maximum 10 MB
                    </p>

                    {documentUploadErrors[task.id] && (
                      <p role="alert" className="mt-2 text-xs text-red-600">
                        {documentUploadErrors[task.id]}
                      </p>
                    )}
                  </div>

                  {documentsByTask[task.id]?.length > 0 && (
                    <div className="mt-4 space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Indexed Documents
                      </p>

                      {documentsByTask[task.id].map((document) => (
                        <div
                          key={document.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-100 bg-white p-3"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText
                              size={16}
                              className="shrink-0 text-teal-700"
                            />

                            <span className="truncate text-xs font-medium text-slate-700">
                              {document.originalName}
                            </span>
                          </div>

<span
  className={`inline-flex items-center gap-1 text-xs font-semibold ${
    document.status === 'ready'
      ? 'text-emerald-700'
      : document.status === 'failed'
        ? 'text-red-600'
        : 'text-amber-600'
  }`}
>
  {document.status === 'ready' ? (
    <>
      <CheckCircle2 size={14} />
      {document.chunkCount} chunks indexed
    </>
  ) : document.status === 'failed' ? (
    'Upload failed'
  ) : (
    'Processing...'
  )}
</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 border-t border-teal-100 pt-4">
                    <label
                      htmlFor={`document-question-${task.id}`}
                      className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700"
                    >
                      <MessageCircle size={15} />
                      Ask a question
                    </label>

                    <textarea
                      id={`document-question-${task.id}`}
                      value={questionsByTask[task.id] ?? ''}
                      onChange={(event) =>
                        setQuestionsByTask((current) => ({
                          ...current,
                          [task.id]: event.target.value,
                        }))
                      }
                      placeholder="Example: What are the main points in this document?"
                      rows={3}
                      maxLength={2000}
                      className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    />

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">
                        Maximum 2,000 characters
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleAskDocument(task.id)}
                        disabled={
                          askingTaskId !== null ||
                          !(questionsByTask[task.id] ?? '').trim()
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {askingTaskId === task.id ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Send size={14} />
                        )}

                        {askingTaskId === task.id
                          ? 'Finding an answer...'
                          : 'Ask Document'}
                      </button>
                    </div>

                    {questionErrors[task.id] && (
                      <p role="alert" className="mt-2 text-xs text-red-600">
                        {questionErrors[task.id]}
                      </p>
                    )}
                  </div>

                  {answersByTask[task.id] && (
                    <div className="mt-4 rounded-xl border border-teal-200 bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h5 className="flex items-center gap-2 text-sm font-semibold text-teal-900">
                          <Sparkles size={16} />
                          Document Answer
                        </h5>

                        <button
                          type="button"
                          onClick={() =>
                            setAnswersByTask((current) => {
                              const updated = { ...current }
                              delete updated[task.id]
                              return updated
                            })
                          }
                          aria-label="Close document answer"
                          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                        {answersByTask[task.id].answer}
                      </p>

                      {answersByTask[task.id].sources.length > 0 ? (
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="text-xs font-semibold text-slate-700">
                            Retrieved Sources ({answersByTask[task.id].sources.length})
                          </p>

                          <div className="mt-3 space-y-3">
                            {answersByTask[task.id].sources.map((source, index) => (
                              <div
                                key={`${source.label}-${source.chunkIndex}-${index}`}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-teal-800">
                                    {source.label}
                                  </span>

                                  <span className="text-xs text-slate-400">
                                    Chunk {source.chunkIndex + 1}
                                  </span>
                                </div>

                                <p className="mt-1 break-all text-xs font-medium text-slate-700">
                                  {source.fileName}
                                </p>

                                <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                                  {source.excerpt}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                          No relevant verified document excerpts were found.
                          Try asking a more specific question or upload a relevant document.
                        </p>
                      )}

                      <p className="mt-3 text-xs text-slate-400">
                        AI-generated answer. Verify important information against the original document.
                      </p>
                    </div>
                  )}
                </section>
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
