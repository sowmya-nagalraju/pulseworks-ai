import { Schema, model, Types } from 'mongoose'

export type WorkspaceRole = 'owner' | 'admin' | 'member'

export type MembershipStatus = 'active' | 'suspended'

export interface IWorkspaceMembership {
  workspaceId: Types.ObjectId
  userId: Types.ObjectId
  role: WorkspaceRole
  status: MembershipStatus
  createdAt?: Date
  updatedAt?: Date
}

const workspaceMembershipSchema =
  new Schema<IWorkspaceMembership>(
    {
      workspaceId: {
        type: Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
      },
      userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      role: {
        type: String,
        enum: ['owner', 'admin', 'member'],
        default: 'member',
        required: true,
      },
      status: {
        type: String,
        enum: ['active', 'suspended'],
        default: 'active',
        required: true,
      },
    },
    {
      timestamps: true,
      versionKey: false,
    }
  )

// A user can have only one membership per workspace.
workspaceMembershipSchema.index(
  { workspaceId: 1, userId: 1 },
  { unique: true }
)

// Efficiently list a user's active workspaces.
workspaceMembershipSchema.index({
  userId: 1,
  status: 1,
  updatedAt: -1,
})

// Efficiently list active workspace members.
workspaceMembershipSchema.index({
  workspaceId: 1,
  status: 1,
  role: 1,
})

export const WorkspaceMembership =
  model<IWorkspaceMembership>(
    'WorkspaceMembership',
    workspaceMembershipSchema
  )