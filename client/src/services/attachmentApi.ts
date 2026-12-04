
import { getSessionToken } from './authSession'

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
  taskId: string,
  file: File
): Promise<TaskAttachment> {
  const formData = new FormData()
  formData.append('file', file)

  const headers = new Headers({
    Accept: 'application/json',
  })

  const token = getSessionToken()

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(
    `${API_BASE_URL}/tasks/${taskId}/attachments`,
    {
      method: 'POST',
      credentials: 'omit',
      headers,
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
