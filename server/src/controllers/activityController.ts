
import type { Request, Response, NextFunction } from 'express'

import { Activity } from '../models/Activity.js'

export async function getActivities(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const filter =
      req.user.role === 'admin'
        ? {}
        : {
            $or: [
              { actorId: req.user._id },
              { recipientIds: req.user._id },
            ],
          }

    const activities = await Activity.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()

    res.status(200).json({
      success: true,
      data: activities.map((activity) => ({
        id: activity._id.toString(),
        actorId: activity.actorId.toString(),
        actorName: activity.actorName,
        action: activity.action,
        taskId: activity.taskId.toString(),
        taskTitle: activity.taskTitle,
        createdAt: activity.createdAt,
      })),
    })
  } catch (error) {
    next(error)
  }
}
