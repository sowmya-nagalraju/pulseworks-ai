
import type { RequestHandler } from 'express'
import { Types } from 'mongoose'

import { getActiveWorkspaceMembership } from '../services/workspaceService.js'

export const requireWorkspace: RequestHandler = async (
  req,
  res,
  next
) => {
  const currentUser = req.user

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  const workspaceId = req.get('X-Workspace-Id')?.trim()

  if (!workspaceId) {
    res.status(400).json({
      success: false,
      message: 'X-Workspace-Id header is required',
    })
    return
  }

  if (!Types.ObjectId.isValid(workspaceId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid workspace ID',
    })
    return
  }

  try {
    const result = await getActiveWorkspaceMembership(
      currentUser._id.toString(),
      workspaceId
    )

    if (!result) {
      res.status(404).json({
        success: false,
        message: 'Workspace not found or access denied',
      })
      return
    }

    req.workspace = result.workspace
    req.workspaceMembership = result.membership

    next()
  } catch (error) {
    next(error)
  }
}
