
import type { RequestHandler } from 'express'
import { fileTypeFromBuffer } from 'file-type'

const allowedImageTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]

export const validateImageSignature: RequestHandler = async (
  req,
  _res,
  next
) => {
  try {
    if (!req.file) {
      next()
      return
    }

    const detectedType = await fileTypeFromBuffer(req.file.buffer)

    if (
      !detectedType ||
      !allowedImageTypes.includes(detectedType.mime) ||
      detectedType.mime !== req.file.mimetype
    ) {
      const error = Object.assign(
        new Error(
          'Invalid image content. Upload a genuine JPEG, PNG, WEBP, or GIF image.'
        ),
        { status: 415 }
      )

      next(error)
      return
    }

    next()
  } catch (error) {
    next(error)
  }
}
