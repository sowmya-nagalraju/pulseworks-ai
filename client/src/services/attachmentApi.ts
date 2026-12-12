
import { createWorkspaceHeaders } from './workspaceHeaders'

export interface TaskAttachment {
  url: string
  publicId: string
  format: string
  bytes: number
  originalName: string
  uploadedAt: string
}

interface AttachmentUploadResponse {
  success: boolean
  message: string
  data: {
    taskId: string
    attachment: TaskAttachment
  }
}

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

export async function uploadTaskAttachment(
  workspaceId: string,
  taskId: string,
  file: File
): Promise<TaskAttachment> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(
    `${API_BASE_URL}/tasks/${taskId}/attachments`,
    {
      method: 'POST',
      credentials: 'omit',
      headers: createWorkspaceHeaders(workspaceId),
      body: formData,
    }
  )

  const result =
    (await response.json()) as AttachmentUploadResponse

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Image upload failed.')
  }

  return result.data.attachment
}
