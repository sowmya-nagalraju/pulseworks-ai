
import { Types } from 'mongoose'

import { Workspace } from '../models/Workspace.js'
import { WorkspaceMembership } from '../models/WorkspaceMembership.js'

export async function createWorkspace(
  userId: string,
  name: string
) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user ID')
  }

  const normalizedName = name.trim()

  if (
    normalizedName.length < 2 ||
    normalizedName.length > 80
  ) {
    throw new Error(
      'Workspace name must contain 2 to 80 characters'
    )
  }

  const workspace = await Workspace.create({
    name: normalizedName,
    createdBy: new Types.ObjectId(userId),
    status: 'active',
  })

  try {
    const membership = await WorkspaceMembership.create({
      workspaceId: workspace._id,
      userId: new Types.ObjectId(userId),
      role: 'owner',
      status: 'active',
    })

    return { workspace, membership }
  } catch (error) {
    await Workspace.deleteOne({ _id: workspace._id })
    throw error
  }
}

export async function listUserWorkspaces(userId: string) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user ID')
  }

  const memberships = await WorkspaceMembership.find({
    userId: new Types.ObjectId(userId),
    status: 'active',
  })
    .select('workspaceId role')
    .lean()

  if (memberships.length === 0) {
    return []
  }

  const workspaces = await Workspace.find({
    _id: {
      $in: memberships.map(
        (membership) => membership.workspaceId
      ),
    },
    status: 'active',
  })
    .sort({ createdAt: -1 })
    .lean()

  const roleByWorkspaceId = new Map(
    memberships.map((membership) => [
      membership.workspaceId.toString(),
      membership.role,
    ])
  )

  return workspaces.map((workspace) => ({
    ...workspace,
    membershipRole: roleByWorkspaceId.get(
      workspace._id.toString()
    ),
  }))
}

export async function getActiveWorkspaceMembership(
  userId: string,
  workspaceId: string
) {
  if (
    !Types.ObjectId.isValid(userId) ||
    !Types.ObjectId.isValid(workspaceId)
  ) {
    return null
  }

  const workspace = await Workspace.findOne({
    _id: new Types.ObjectId(workspaceId),
    status: 'active',
  }).lean()

  if (!workspace) {
    return null
  }

  const membership = await WorkspaceMembership.findOne({
    workspaceId: workspace._id,
    userId: new Types.ObjectId(userId),
    status: 'active',
  }).lean()

  if (!membership) {
    return null
  }

  return { workspace, membership }
}
