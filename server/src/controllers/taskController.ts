
import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { Task } from '../models/Task.js'
import { User } from '../models/User.js'

import type {
  CreateTaskInput,
  UpdateTaskInput,
} from '../schemas/taskSchema.js'

// CREATE TASK
export const createTask: RequestHandler = async (req, res) => {
  const currentUser = req.user

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  const taskData = req.body as CreateTaskInput

  // Only administrators can assign tasks to users
  if (taskData.assignedTo && currentUser.role !== 'admin') {
    res.status(403).json({
      success: false,
      message: 'Only administrators can assign tasks',
    })
    return
  }

  // Verify that the assigned user exists
  if (taskData.assignedTo) {
    const assignedUserExists = await User.exists({
      _id: taskData.assignedTo,
      isActive: true,
    })

    if (!assignedUserExists) {
      res.status(400).json({
        success: false,
        message: 'Assigned user does not exist or is inactive',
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

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return
  }

  const accessFilter =
    currentUser.role === 'admin'
      ? {}
      : {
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

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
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

  const accessFilter =
    currentUser.role === 'admin'
      ? {}
      : {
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

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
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

  const updates = req.body as UpdateTaskInput

  // Members cannot assign or reassign tasks
  if (
    currentUser.role !== 'admin' &&
    updates.assignedTo &&
    updates.assignedTo !== null
  ) {
    res.status(403).json({
      success: false,
      message: 'Only administrators can assign tasks',
    })
    return
  }

  // Verify the assigned user
  if (updates.assignedTo) {
    const assignedUserExists = await User.exists({
      _id: updates.assignedTo,
      isActive: true,
    })

    if (!assignedUserExists) {
      res.status(400).json({
        success: false,
        message: 'Assigned user does not exist or is inactive',
      })
      return
    }
  }

  const accessFilter =
    currentUser.role === 'admin'
      ? {}
      : {
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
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

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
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

  const accessFilter =
    currentUser.role === 'admin'
      ? {}
      : {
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

  res.status(200).json({
    success: true,
    message: 'Task deleted successfully',
  })
}
