
import { Schema, model, Types } from 'mongoose'

export const DOCUMENT_EMBEDDING_DIMENSIONS = 1536

export interface IDocumentChunk {
  workspaceId: Types.ObjectId
  taskId: Types.ObjectId
  documentId: Types.ObjectId
  chunkIndex: number
  text: string
  tokenEstimate: number
  embedding: number[]
  createdAt?: Date
  updatedAt?: Date
}

const documentChunkSchema = new Schema<IDocumentChunk>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
      maxlength: 6000,
    },
    tokenEstimate: {
      type: Number,
      required: true,
      min: 1,
      max: 2000,
    },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (values: number[]) =>
          Array.isArray(values) &&
          values.length === DOCUMENT_EMBEDDING_DIMENSIONS &&
          values.every(
            (value) =>
              typeof value === 'number' &&
              Number.isFinite(value)
          ),
        message:
          'Embedding must contain exactly 1536 finite numeric values.',
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

documentChunkSchema.index(
  {
    documentId: 1,
    chunkIndex: 1,
  },
  {
    unique: true,
  }
)

documentChunkSchema.index({
  workspaceId: 1,
  taskId: 1,
  documentId: 1,
})

export const DocumentChunk = model<IDocumentChunk>(
  'DocumentChunk',
  documentChunkSchema
)
