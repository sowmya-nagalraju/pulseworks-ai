
import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { Task } from '../models/Task.js'
import { User } from '../models/User.js'
import { WorkspaceMembership } from '../models/WorkspaceMembership.js'

import type {
  CreateTaskInput,
  UpdateTaskInput,
} from '../schemas/taskSchema.js'

import {
  recordActivity,
} from '../services/activityService.js'

import type {
  ActivityAction,
} from '../models/Activity.js'

interface ActivityInput {
  actorId: string
  actorName: string
  action: ActivityAction
  taskId: string
  taskTitle: string
  recipientIds: string[]
}

async function recordActivitySafely(
  input: ActivityInput
): Promise<void> {
  try {
    await recordActivity(input)
  } catch (error) {
    console.error('[Activity] Unable to record event:', error)
  }
}

function getTaskRecipients(
  createdBy: unknown,
  assignedTo: unknown,
  actorId: string
): string[] {
  const recipients = [
    actorId,
    createdBy ? String(createdBy) : '',
    assignedTo ? String(assignedTo) : '',
  ]

  return [...new Set(recipients.filter(Boolean))]
}

// CREATE TASK
export const createTask: RequestHandler = async (req, res) => {
  const currentUser = req.user
  const membership = req.workspaceMembership

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required',
    })
    return
  }

  const workspaceId = membership.workspaceId
  const isWorkspaceAdmin =
    membership.role === 'owner' ||
    membership.role === 'admin'

  const taskData = req.body as CreateTaskInput

  if (taskData.assignedTo && !isWorkspaceAdmin) {
    res.status(403).json({
      success: false,
      message: 'Only workspace owners and administrators can assign tasks',
    })
    return
  }

  if (taskData.assignedTo) {
    const assignedUserId = new mongoose.Types.ObjectId(
      taskData.assignedTo
    )

    const [assignedUserExists, activeMembershipExists] =
      await Promise.all([
        User.exists({
          _id: assignedUserId,
          isActive: true,
        }),
        WorkspaceMembership.exists({
          workspaceId,
          userId: assignedUserId,
          status: 'active',
        }),
      ])

    if (!assignedUserExists || !activeMembershipExists) {
      res.status(400).json({
        success: false,
        message: 'Assigned user must be an active member of this workspace',
      })
      return
    }
  }

  const task = await Task.create({
    title: taskData.title,
    description: taskData.description,
    priority: taskData.priority,
    status: taskData.status,
    dueDate: taskData.dueDate,
    assigneeName: taskData.assigneeName,
    assignedTo: taskData.assignedTo ?? null,
    createdBy: currentUser._id,
    workspaceId,
  })

  await recordActivitySafely({
    actorId: currentUser._id.toString(),
    actorName: currentUser.name,
    action: 'task_created',
    taskId: task._id.toString(),
    taskTitle: task.title,
    recipientIds: getTaskRecipients(
      task.createdBy,
      task.assignedTo,
      currentUser._id.toString()
    ),
  })

  res.status(201).json({
    success: true,
    message: 'Task created successfully',
    data: task,
  })
}

// GET ALL ACCESSIBLE TASKS
export const getAllTasks: RequestHandler = async (req, res) => {
  const currentUser = req.user
  const membership = req.workspaceMembership

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required',
    })
    return
  }

  const workspaceId = membership.workspaceId

  const accessFilter =
    membership.role === 'owner' ||
    membership.role === 'admin'
      ? { workspaceId }
      : {
          workspaceId,
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
        }

  const tasks = await Task.find(accessFilter)
    .sort({ createdAt: -1 })
    .lean()

  res.status(200).json({
    success: true,
    count: tasks.length,
    data: tasks,
  })
}

// GET TASK BY ID
export const getTaskById: RequestHandler = async (req, res) => {
  const taskId = req.params.id
  const currentUser = req.user
  const membership = req.workspaceMembership

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required',
    })
    return
  }

  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  const workspaceId = membership.workspaceId

  const accessFilter =
    membership.role === 'owner' ||
    membership.role === 'admin'
      ? { workspaceId }
      : {
          workspaceId,
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
        }

  const task = await Task.findOne({
    _id: taskId,
    ...accessFilter,
  }).lean()

  if (!task) {
    res.status(404).json({
      success: false,
      message: 'Task not found',
    })
    return
  }

  res.status(200).json({
    success: true,
    data: task,
  })
}

// UPDATE TASK
export const updateTask: RequestHandler = async (req, res) => {
  const taskId = req.params.id
  const currentUser = req.user
  const membership = req.workspaceMembership

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required',
    })
    return
  }

  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  const workspaceId = membership.workspaceId
  const isWorkspaceAdmin =
    membership.role === 'owner' ||
    membership.role === 'admin'

  const updates = req.body as UpdateTaskInput

  const accessFilter =
    isWorkspaceAdmin
      ? { workspaceId }
      : {
          workspaceId,
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
        }

  const existingTask = await Task.findOne({
    _id: taskId,
    ...accessFilter,
  }).lean()

  if (!existingTask) {
    res.status(404).json({
      success: false,
      message: 'Task not found',
    })
    return
  }

  // Members may unassign a task, but cannot assign it to someone.
  if (
    !isWorkspaceAdmin &&
    updates.assignedTo &&
    updates.assignedTo !== null
  ) {
    res.status(403).json({
      success: false,
      message: 'Only workspace owners and administrators can assign tasks',
    })
    return
  }

  if (updates.assignedTo) {
    const assignedUserId = new mongoose.Types.ObjectId(
      updates.assignedTo
    )

    const [assignedUserExists, activeMembershipExists] =
      await Promise.all([
        User.exists({
          _id: assignedUserId,
          isActive: true,
        }),
        WorkspaceMembership.exists({
          workspaceId,
          userId: assignedUserId,
          status: 'active',
        }),
      ])

    if (!assignedUserExists || !activeMembershipExists) {
      res.status(400).json({
        success: false,
        message: 'Assigned user must be an active member of this workspace',
      })
      return
    }
  }

  const task = await Task.findOneAndUpdate(
    {
      _id: taskId,
      ...accessFilter,
    },
    { $set: updates },
    {
      new: true,
      runValidators: true,
    }
  )

  if (!task) {
    res.status(404).json({
      success: false,
      message: 'Task not found',
    })
    return
  }

  const assignmentChanged =
    Object.prototype.hasOwnProperty.call(updates, 'assignedTo') &&
    String(existingTask.assignedTo ?? '') !==
      String(task.assignedTo ?? '')

  let action: ActivityAction = 'task_updated'

  if (
    updates.status === 'Completed' &&
    existingTask.status !== 'Completed'
  ) {
    action = 'task_completed'
  } else if (assignmentChanged) {
    action = 'task_assigned'
  }

  const recipientIds = getTaskRecipients(
    task.createdBy,
    task.assignedTo,
    currentUser._id.toString()
  )

  if (assignmentChanged && existingTask.assignedTo) {
    recipientIds.push(existingTask.assignedTo.toString())
  }

  await recordActivitySafely({
    actorId: currentUser._id.toString(),
    actorName: currentUser.name,
    action,
    taskId: task._id.toString(),
    taskTitle: task.title,
    recipientIds: [...new Set(recipientIds)],
  })

  res.status(200).json({
    success: true,
    message: 'Task updated successfully',
    data: task,
  })
}

// DELETE TASK
export const deleteTask: RequestHandler = async (req, res) => {
  const taskId = req.params.id
  const currentUser = req.user
  const membership = req.workspaceMembership

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required',
    })
    return
  }

  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  const workspaceId = membership.workspaceId

  const accessFilter =
    membership.role === 'owner' ||
    membership.role === 'admin'
      ? { workspaceId }
      : {
          workspaceId,
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
        }

  const task = await Task.findOneAndDelete({
    _id: taskId,
    ...accessFilter,
  })

  if (!task) {
    res.status(404).json({
      success: false,
      message: 'Task not found',
    })
    return
  }

  await recordActivitySafely({
    actorId: currentUser._id.toString(),
    actorName: currentUser.name,
    action: 'task_deleted',
    taskId: task._id.toString(),
    taskTitle: task.title,
    recipientIds: getTaskRecipients(
      task.createdBy,
      task.assignedTo,
      currentUser._id.toString()
    ),
  })

  res.status(200).json({
    success: true,
    message: 'Task deleted successfully',
  })
}
