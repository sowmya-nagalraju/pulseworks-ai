
import { createWorkspaceHeaders } from './workspaceHeaders'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

export interface UploadedDocument {
  id: string
  taskId: string
  originalName: string
  mimeType: string
  bytes: number
  characterCount: number
  chunkCount: number
  status: 'processing' | 'ready' | 'failed'
  createdAt: string
}

export interface DocumentSource {
  label: string
  fileName: string
  chunkIndex: number
  excerpt: string
}

export interface AskDocumentResponse {
  taskId: string
  question: string
  answer: string
  sources: DocumentSource[]
}

interface ApiResponse<T> {
  success: boolean
  message?: string
  data: T
}

export async function uploadTaskDocument(
  workspaceId: string,
  taskId: string,
  file: File
): Promise<UploadedDocument> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(
    `${API_BASE_URL}/tasks/${taskId}/documents`,
    {
      method: 'POST',
      credentials: 'omit',
      headers: createWorkspaceHeaders(workspaceId),
      body: formData,
    }
  )

  const result =
    (await response.json()) as ApiResponse<{
      document: UploadedDocument
    }>

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Document upload failed.'
    )
  }

  return result.data.document
}

export async function askDocumentQuestion(
  workspaceId: string,
  taskId: string,
  question: string
): Promise<AskDocumentResponse> {
  const response = await fetch(
    `${API_BASE_URL}/ai/ask-document`,
    {
      method: 'POST',
      credentials: 'omit',
      headers: createWorkspaceHeaders(workspaceId, true),
      body: JSON.stringify({
        taskId,
        question,
        topK: 5,
      }),
    }
  )

  const result =
    (await response.json()) as ApiResponse<AskDocumentResponse>

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Unable to answer your document question.'
    )
  }

  return result.data
}


export async function getTaskDocuments(
  taskId: string,
  workspaceId: string
): Promise<UploadedDocument[]> {
  if (!taskId.trim() || !workspaceId.trim()) {
    throw new Error('Task and workspace are required.')
  }

  const response = await fetch(
    `${API_BASE_URL}/tasks/${taskId}/documents`,
    {
      method: 'GET',
      credentials: 'omit',
      headers: createWorkspaceHeaders(workspaceId),
    }
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Unable to load task documents.'
    )
  }

  return result.data.documents as UploadedDocument[]
}
