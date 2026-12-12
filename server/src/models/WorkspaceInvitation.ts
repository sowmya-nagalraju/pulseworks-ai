import { Schema, model, Types } from 'mongoose'

export type InvitationRole = 'admin' | 'member'

export type InvitationStatus =
  | 'pending'
  | 'accepted'
  | 'revoked'

export interface IWorkspaceInvitation {
  workspaceId: Types.ObjectId
  email: string
  role: InvitationRole
  tokenHash: string
  invitedBy: Types.ObjectId
  status: InvitationStatus
  expiresAt: Date
  acceptedAt?: Date | null
  acceptedBy?: Types.ObjectId | null
  revokedAt?: Date | null
  createdAt?: Date
  updatedAt?: Date
}

const workspaceInvitationSchema =
  new Schema<IWorkspaceInvitation>(
    {
      workspaceId: {
        type: Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
      },
      email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        maxlength: 254,
      },
      role: {
        type: String,
        enum: ['admin', 'member'],
        default: 'member',
        required: true,
      },
      tokenHash: {
        type: String,
        required: true,
        unique: true,
        select: false,
        match: /^[a-f0-9]{64}$/i,
      },
      invitedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      status: {
        type: String,
        enum: ['pending', 'accepted', 'revoked'],
        default: 'pending',
        required: true,
      },
      expiresAt: {
        type: Date,
        required: true,
      },
      acceptedAt: {
        type: Date,
        default: null,
      },
      acceptedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        default: null,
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

// Only one pending invitation per email and workspace.
workspaceInvitationSchema.index(
  { workspaceId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: 'pending',
    },
  }
)

workspaceInvitationSchema.index({
  workspaceId: 1,
  status: 1,
  expiresAt: 1,
})

export const WorkspaceInvitation =
  model<IWorkspaceInvitation>(
    'WorkspaceInvitation',
    workspaceInvitationSchema
  )