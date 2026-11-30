
import { Schema, model, Types } from 'mongoose'

export interface ITask {
  title: string
  description: string
  priority: 'Low' | 'Medium' | 'High'
  status: 'Todo' | 'In Progress' | 'Completed'
  dueDate: Date
  assignedTo?: Types.ObjectId | null
  createdBy?: Types.ObjectId | null
  createdAt?: Date
  updatedAt?: Date
}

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
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

export const Task = model<ITask>('Task', taskSchema)
