
import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { Task } from '../models/Task.js'
import { uploadToCloudinary } from '../services/cloudinaryService.js'
import cloudinary from '../config/cloudinary.js'

export const uploadTaskAttachment: RequestHandler = async (
  req,
  res
) => {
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

  if (!req.file) {
    res.status(400).json({
      success: false,
      message: 'Please select an image to upload',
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
  })

  if (!task) {
    res.status(404).json({
      success: false,
      message: 'Task not found',
    })
    return
  }

  const uploadedImage = await uploadToCloudinary(req.file)

  try {
    task.attachments.push({
      url: uploadedImage.url,
      publicId: uploadedImage.publicId,
      format: uploadedImage.format,
      bytes: uploadedImage.bytes,
      originalName: uploadedImage.originalName,
      uploadedAt: new Date(),
    })

    await task.save()
  } catch (error) {
    try {
      await cloudinary.uploader.destroy(
        uploadedImage.publicId,
        { resource_type: 'image' }
      )
    } catch (cleanupError) {
      console.error(
        'Cloudinary cleanup failed:',
        cleanupError
      )
    }

    throw error
  }

  res.status(201).json({
    success: true,
    message: 'Task attachment uploaded successfully',
    data: {
      taskId: task._id,
      attachment: task.attachments[
        task.attachments.length - 1
      ],
    },
  })
}
