import type { ErrorRequestHandler } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'

export const errorMiddleware: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next
): void => {
  console.error('API Error:', error)

  let statusCode =
    typeof error.status === 'number' ? error.status : 500

  let message =
    error instanceof Error
      ? error.message
      : 'An unexpected error occurred.'

  // Multer upload errors
  if (error instanceof multer.MulterError) {
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        statusCode = 413
        message = 'Image size cannot exceed 5 MB.'
        break

      case 'LIMIT_FILE_COUNT':
      case 'LIMIT_UNEXPECTED_FILE':
        statusCode = 400
        message = 'Only one image file is allowed per upload.'
        break

      default:
        statusCode = 400
        message = 'Image upload failed. Please check the uploaded file.'
    }
  }

  // MongoDB validation errors
  if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400
    message = 'Database validation failed.'
  }

  // Invalid MongoDB values
  if (error instanceof mongoose.Error.CastError) {
    statusCode = 400
    message = 'Invalid resource identifier or value.'
  }

  // Duplicate MongoDB records
  if (
    error instanceof mongoose.mongo.MongoServerError &&
    error.code === 11000
  ) {
    statusCode = 409
    message = 'A record with this unique value already exists.'
  }

  // Malformed JSON request bodies
  if (
    error instanceof SyntaxError &&
    'body' in error
  ) {
    statusCode = 400
    message = 'Invalid JSON request body.'
  }

  // Never expose internal server error details
  if (statusCode >= 500) {
    message = 'Internal server error.'
  }

  res.status(statusCode).json({
    success: false,
    message,
  })
}