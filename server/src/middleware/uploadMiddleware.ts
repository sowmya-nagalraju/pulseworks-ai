import multer from 'multer'
import type { Request } from 'express'

const MAX_FILE_SIZE = 5 * 1024 * 1024

const allowedMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]

const storage = multer.memoryStorage()

const fileFilter: multer.Options['fileFilter'] = (
  _req: Request,
  file: Express.Multer.File,
  callback
) => {
  if (!allowedMimeTypes.includes(file.mimetype)) {
  const error = new Error(
    'Invalid file type. Only JPEG, PNG, WEBP, and GIF images are allowed.'
  )

  Object.assign(error, { status: 415 })

  callback(error)
  return
}

  callback(null, true)
}

export const uploadImage = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter,
})