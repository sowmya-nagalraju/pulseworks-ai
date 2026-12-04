
import { Types } from 'mongoose'

import {
  Activity,
  type ActivityAction,
} from '../models/Activity.js'
import { getSocketServer } from '../sockets/socketServer.js'

interface RecordActivityInput {
  actorId: string
  actorName: string
  action: ActivityAction
  taskId: string
  taskTitle: string
  recipientIds: string[]
}

export async function recordActivity(
  input: RecordActivityInput
): Promise<void> {
  const recipientIds = [
    ...new Set([
      input.actorId,
      ...input.recipientIds,
    ]),
  ].filter((id) => Types.ObjectId.isValid(id))

  const activity = await Activity.create({
    actorId: new Types.ObjectId(input.actorId),
    actorName: input.actorName,
    action: input.action,
    taskId: new Types.ObjectId(input.taskId),
    taskTitle: input.taskTitle,
    recipientIds: recipientIds.map(
      (id) => new Types.ObjectId(id)
    ),
  })

  const payload = {
    id: activity._id.toString(),
    actorId: input.actorId,
    actorName: input.actorName,
    action: input.action,
    taskId: input.taskId,
    taskTitle: input.taskTitle,
    createdAt: activity.createdAt ?? new Date(),
  }

  const io = getSocketServer()

  for (const recipientId of recipientIds) {
    io.to(`user:${recipientId}`).emit(
      'activity:new',
      payload
    )
  }

  // Administrators can view all workspace tasks.
  io.to('role:admin').emit('activity:new', payload)
}
