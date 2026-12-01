import { Readable } from 'node:stream'
import type { UploadApiResponse } from 'cloudinary'

import cloudinary from '../config/cloudinary.js'

interface UploadResult {
  url: string
  publicId: string
  format: string
  bytes: number
  originalName: string
}

export function uploadToCloudinary(
  file: Express.Multer.File
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'pulseworks/task-attachments',
        resource_type: 'image',
        use_filename: false,
        unique_filename: true,
        overwrite: false,
      },
      (
        error: Error | undefined,
        result: UploadApiResponse | undefined
      ) => {
        if (error) {
          reject(error)
          return
        }

        if (!result) {
          reject(new Error('Cloudinary did not return an upload result'))
          return
        }

        if (!result.secure_url.startsWith('https://')) {
          reject(new Error('Cloudinary returned an insecure image URL'))
          return
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          format: result.format,
          bytes: result.bytes,
          originalName: file.originalname,
        })
      }
    )

    Readable.from(file.buffer).pipe(uploadStream)
  })
}