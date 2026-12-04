
import { Schema, model, Types } from 'mongoose'

export type ActivityAction =
  | 'task_created'
  | 'task_updated'
  | 'task_assigned'
  | 'task_completed'
  | 'task_deleted'

export interface IActivity {
  actorId: Types.ObjectId
  actorName: string
  action: ActivityAction
  taskId: Types.ObjectId
  taskTitle: string
  recipientIds: Types.ObjectId[]
  createdAt?: Date
}

const activitySchema = new Schema<IActivity>(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    action: {
      type: String,
      enum: [
        'task_created',
        'task_updated',
        'task_assigned',
        'task_completed',
        'task_deleted',
      ],
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    taskTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    recipientIds: {
      type: [Schema.Types.ObjectId],
      ref: 'User',
      default: [],
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
)

activitySchema.index({ recipientIds: 1, createdAt: -1 })
activitySchema.index({ actorId: 1, createdAt: -1 })

export const Activity = model<IActivity>(
  'Activity',
  activitySchema
)
