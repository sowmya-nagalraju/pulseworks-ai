
import {
  Schema,
  model,
  Types,
} from 'mongoose'

export interface IMessage {
  senderId: Types.ObjectId
  recipientId: Types.ObjectId
  content: string
  readAt: Date | null
  createdAt?: Date
}

const messageSchema = new Schema<IMessage>(
  {
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
    versionKey: false,
  }
)

// Efficiently retrieve conversations in chronological order.
messageSchema.index({
  senderId: 1,
  recipientId: 1,
  createdAt: -1,
})

// Efficiently retrieve unread messages.
messageSchema.index({
  recipientId: 1,
  readAt: 1,
  createdAt: -1,
})

export const Message = model<IMessage>(
  'Message',
  messageSchema
)
