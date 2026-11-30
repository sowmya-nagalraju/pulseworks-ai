import type { Request, Response, NextFunction } from 'express'

export function notFoundMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`)

  Object.assign(error, { status: 404 })

  next(error)
}