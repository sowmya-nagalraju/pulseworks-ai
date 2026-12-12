import { Schema, model, Types } from 'mongoose'

export type WorkspaceStatus = 'active' | 'archived'

export interface IWorkspace {
  name: string
  createdBy: Types.ObjectId
  status: WorkspaceStatus
  createdAt?: Date
  updatedAt?: Date
}

const workspaceSchema = new Schema<IWorkspace>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

workspaceSchema.index({ createdBy: 1, createdAt: -1 })

export const Workspace = model<IWorkspace>(
  'Workspace',
  workspaceSchema
)