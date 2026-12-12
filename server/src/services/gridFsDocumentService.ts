import mongoose from 'mongoose'
import { GridFSBucket, ObjectId } from 'mongodb'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export interface GridFsDocumentMetadata {
  workspaceId: string
  uploadedBy: string
  mimeType: string
}

function getDocumentBucket(): GridFSBucket {
  const database = mongoose.connection.db

  if (!database) {
    throw new Error(
      'MongoDB must be connected before accessing document storage.'
    )
  }

  return new GridFSBucket(database, {
    bucketName: 'documents',
  })
}

export async function uploadDocumentToGridFS(
  buffer: Buffer,
  filename: string,
  metadata: GridFsDocumentMetadata
): Promise<ObjectId> {
  if (!buffer.length) {
    throw new Error('Cannot store an empty document.')
  }

  const bucket = getDocumentBucket()

  const uploadStream = bucket.openUploadStream(filename, {
    metadata: {
      workspaceId: metadata.workspaceId,
      uploadedBy: metadata.uploadedBy,
      mimeType: metadata.mimeType,
    },
  })

  try {
    await pipeline(
      Readable.from(buffer),
      uploadStream
    )

    return uploadStream.id as ObjectId
  } catch (error) {
    try {
      await uploadStream.abort()
    } catch {
      // Preserve the original upload error if cleanup also fails.
    }

    throw error
  }
}

export function getDocumentFromGridFS(fileId: ObjectId) {
  return getDocumentBucket().openDownloadStream(fileId)
}

export async function deleteDocumentFromGridFS(
  fileId: ObjectId
): Promise<void> {
  await getDocumentBucket().delete(fileId)
}
