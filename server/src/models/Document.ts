
import { Schema, model, Types } from 'mongoose'

export type DocumentMimeType =
  | 'application/pdf'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  | 'text/plain'

export type DocumentStatus =
  | 'processing'
  | 'ready'
  | 'failed'

export interface IDocument {
  workspaceId: Types.ObjectId
  taskId: Types.ObjectId
  uploadedBy: Types.ObjectId
  gridFsFileId: Types.ObjectId
  originalName: string
  mimeType: DocumentMimeType
  bytes: number
  characterCount: number
  chunkCount: number
  status: DocumentStatus
  createdAt?: Date
  updatedAt?: Date
}

const documentSchema = new Schema<IDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    gridFsFileId: {
      type: Schema.Types.ObjectId,
      required: true,
      unique: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      enum: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain',
      ],
      required: true,
    },
    bytes: {
      type: Number,
      required: true,
      min: 1,
      max: 10 * 1024 * 1024,
    },
    characterCount: {
      type: Number,
      required: true,
      min: 0,
      max: 1_000_000,
      default: 0,
    },
    chunkCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ['processing', 'ready', 'failed'],
      default: 'processing',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

documentSchema.index({
  workspaceId: 1,
  createdAt: -1,
})

documentSchema.index({
  workspaceId: 1,
  taskId: 1,
  createdAt: -1,
})

documentSchema.index({
  workspaceId: 1,
  status: 1,
})

export const Document = model<IDocument>(
  'Document',
  documentSchema
)
