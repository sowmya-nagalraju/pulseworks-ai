import type {
  ErrorRequestHandler,
} from 'express'

import mongoose from 'mongoose'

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

  if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400
    message = 'Database validation failed.'
  }

  if (error instanceof mongoose.Error.CastError) {
    statusCode = 400
    message = 'Invalid resource identifier or value.'
  }

  if (
    error instanceof mongoose.mongo.MongoServerError &&
    error.code === 11000
  ) {
    statusCode = 409
    message = 'A record with this unique value already exists.'
  }

  if (statusCode >= 500) {
    message = 'Internal server error.'
  }

  res.status(statusCode).json({
    success: false,
    message,
  })
}