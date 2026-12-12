
import type { RequestHandler } from 'express'

import {
  createWorkspace,
  listUserWorkspaces,
} from '../services/workspaceService.js'

import type {
  CreateWorkspaceInput,
} from '../schemas/workspaceSchema.js'

export const createWorkspaceController: RequestHandler = async (
  req,
  res
) => {
  const currentUser = req.user

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  const input = req.body as CreateWorkspaceInput

  const result = await createWorkspace(
    currentUser._id.toString(),
    input.name
  )

  res.status(201).json({
    success: true,
    message: 'Workspace created successfully',
    data: {
      workspace: result.workspace,
      membership: {
        role: result.membership.role,
        status: result.membership.status,
      },
    },
  })
}

export const getUserWorkspacesController: RequestHandler = async (
  req,
  res
) => {
  const currentUser = req.user

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  const workspaces = await listUserWorkspaces(
    currentUser._id.toString()
  )

  res.status(200).json({
    success: true,
    count: workspaces.length,
    data: workspaces,
  })
}


export const getCurrentWorkspaceController: RequestHandler = async (
  req,
  res
) => {
  if (!req.workspace || !req.workspaceMembership) {
    res.status(403).json({
      success: false,
      message: 'Workspace access has not been verified',
    })
    return
  }

  res.status(200).json({
    success: true,
    data: {
      workspace: req.workspace,
      membership: {
        role: req.workspaceMembership.role,
        status: req.workspaceMembership.status,
      },
    },
  })
}
