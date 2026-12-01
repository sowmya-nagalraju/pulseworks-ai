
export type TaskPriority = 'Low' | 'Medium' | 'High'

export type TaskStatus =
  | 'Todo'
  | 'In Progress'
  | 'Completed'

export interface TaskAttachment {
  url: string
  publicId: string
  format: string
  bytes: number
  originalName: string
  uploadedAt: string
}

export interface TaskFormData {
  title: string
  description: string
  priority: TaskPriority
  status: TaskStatus
  dueDate: string
  assignedTo: string
}

export interface Task extends TaskFormData {
  id: string
  createdAt: string
  attachments?: TaskAttachment[]
}
