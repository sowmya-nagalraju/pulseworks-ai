import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { Task } from '../models/Task.js'
import { uploadToCloudinary } from '../services/cloudinaryService.js'
import cloudinary from '../config/cloudinary.js'

// UPLOAD TASK ATTACHMENT
export const uploadTaskAttachment: RequestHandler = async (
  req,
  res
) => {
  const taskId = req.params.id

  // Validate task ID
  if (!mongoose.isValidObjectId(taskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID',
    })
    return
  }

  // Check whether an image was provided
  if (!req.file) {
    res.status(400).json({
      success: false,
      message: 'Please select an image to upload',
    })
    return
  }

  // Find the task before uploading to avoid orphaned cloud files
  const task = await Task.findById(taskId)

  if (!task) {
    res.status(404).json({
      success: false,
      message: 'Task not found',
    })
    return
  }

  // Upload image to Cloudinary
  const uploadedImage = await uploadToCloudinary(req.file)

  try {
    // Save attachment metadata in MongoDB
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
    // Remove the Cloudinary image if MongoDB saving fails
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