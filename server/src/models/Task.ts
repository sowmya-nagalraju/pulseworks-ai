
import { Schema, model, Types } from 'mongoose'

export interface IAttachment {
  url: string
  publicId: string
  format: string
  bytes: number
  originalName: string
  uploadedAt: Date
}

export interface ITask {
  title: string
  description: string
  priority: 'Low' | 'Medium' | 'High'
  status: 'Todo' | 'In Progress' | 'Completed'
  dueDate: Date
  attachments: IAttachment[]
  assigneeName: string
  assignedTo?: Types.ObjectId | null
  createdBy?: Types.ObjectId | null
  workspaceId?: Types.ObjectId
  createdAt?: Date
  updatedAt?: Date
}

const attachmentSchema = new Schema<IAttachment>(
  {
    url: {
      type: String,
      required: true,
      match: /^https:\/\/.+/,
    },
    publicId: {
      type: String,
      required: true,
    },
    format: {
      type: String,
      required: true,
    },
    bytes: {
      type: Number,
      required: true,
      min: 1,
      max: 5 * 1024 * 1024,
    },
    originalName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  }
)

const taskSchema = new Schema<ITask>(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: 3,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
      required: true,
    },
    status: {
      type: String,
      enum: ['Todo', 'In Progress', 'Completed'],
      default: 'Todo',
      required: true,
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    assigneeName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
        workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

export const Task = model<ITask>('Task', taskSchema)
