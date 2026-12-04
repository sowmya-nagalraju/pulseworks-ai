
import { Schema, model, Types } from 'mongoose'

export interface ISession {
  userId: Types.ObjectId
  tokenHash: string
  expiresAt: Date
  revokedAt: Date | null
  createdAt?: Date
  updatedAt?: Date
}

const sessionSchema = new Schema<ISession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

// Automatically remove expired sessions.
sessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
)

// Efficient lookup of sessions belonging to a user.
sessionSchema.index({
  userId: 1,
  revokedAt: 1,
})

export const Session = model<ISession>(
  'Session',
  sessionSchema
)
