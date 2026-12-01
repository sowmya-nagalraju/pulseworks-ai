
import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { Task } from '../models/Task.js'
import type {
  CreateTaskInput,
  UpdateTaskInput,
} from '../schemas/taskSchema.js'

// CREATE TASK
export const createTask: RequestHandler = async (req, res) => {
  const taskData = req.body as CreateTaskInput

  const task = await Task.create({
    title: taskData.title,
    description: taskData.description,
    priority: taskData.priority,
    status: taskData.status,
    dueDate: taskData.dueDate,
    assigneeName: taskData.assigneeName,
    assignedTo: taskData.assignedTo ?? null,
    createdBy: null,
  })

  res.status(201).json({
    success: true,
    message: 'Task created successfully',
    data: task,
  })
}

// GET ALL TASKS
export const getAllTasks: RequestHandler = async (_req, res) => {
  const tasks = await Task.find()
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

  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  const task = await Task.findById(taskId).lean()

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

  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  const updates = req.body as UpdateTaskInput

  const task = await Task.findByIdAndUpdate(
    taskId,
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

  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  const task = await Task.findByIdAndDelete(taskId)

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
