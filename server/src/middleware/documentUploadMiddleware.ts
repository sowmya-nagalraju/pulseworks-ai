
import multer from 'multer'
import type { Request } from 'express'

const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024

const allowedMimeTypes = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]

const fileFilter: multer.Options['fileFilter'] = (
  _req: Request,
  file: Express.Multer.File,
  callback
) => {
  if (!allowedMimeTypes.includes(file.mimetype)) {
    const error = Object.assign(
      new Error('Only PDF, DOCX, and TXT documents are allowed.'),
      { status: 415 }
    )

    callback(error)
    return
  }

  callback(null, true)
}

export const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
    files: 1,
  },
  fileFilter,
})
