
import type { Request, Response } from 'express'

import { Task } from '../models/Task.js'
import { summarizeTaskWithAI, OpenRouterError } from '../services/openRouterService.js'

export const summarizeTask = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const { taskId } = req.body

    const accessFilter =
      req.user.role === 'admin'
        ? {}
        : {
            $or: [
              { createdBy: req.user._id },
              { assignedTo: req.user._id },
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

    const summary = await summarizeTaskWithAI({
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate.toISOString().slice(0, 10),
    })

    res.status(200).json({
      success: true,
      message: 'Task summary generated successfully',
      data: {
        taskId: task._id,
        summary,
        model: 'AI',
      },
    })
  } catch (error) {
    if (error instanceof OpenRouterError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      })
      return
    }

    console.error('AI task summarization failed:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to generate task summary',
    })
  }
}
