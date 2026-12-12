
import type { RequestHandler } from 'express'
import mongoose, { Types } from 'mongoose'

import { Task } from '../models/Task.js'
import { Document } from '../models/Document.js'
import { DocumentChunk } from '../models/DocumentChunk.js'

import {
  extractDocumentText,
  type SupportedDocumentMimeType,
} from '../services/documentExtractionService.js'

import { chunkDocumentText } from '../services/documentChunkingService.js'

import {
  deleteDocumentFromGridFS,
  uploadDocumentToGridFS,
} from '../services/gridFsDocumentService.js'

import { generateDocumentEmbeddings } from '../services/embeddingService.js'

const EMBEDDING_BATCH_SIZE = 32

function sanitizeFilename(filename: string): string {
  const sanitized = filename
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[\\/]/g, '_')
    .trim()
    .slice(0, 255)

  return sanitized || 'uploaded-document'
}

export const uploadTaskDocument: RequestHandler = async (
  req,
  res,
  next
) => {
  const currentUser = req.user
  const membership = req.workspaceMembership
  const taskId = req.params.id
const validTaskId =
  typeof taskId === 'string' ? taskId : undefined

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required.',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required.',
    })
    return
  }

  if (!validTaskId || !mongoose.isValidObjectId(validTaskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID.',
    })
    return
  }

  const file = req.file

  if (!file) {
    res.status(400).json({
      success: false,
      message: 'Please select a document to upload.',
    })
    return
  }

  const workspaceId = membership.workspaceId.toString()
  const userId = currentUser._id.toString()

  const accessFilter =
    membership.role === 'owner' ||
    membership.role === 'admin'
      ? { workspaceId: membership.workspaceId }
      : {
          workspaceId: membership.workspaceId,
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
        }

  let gridFsFileId: Types.ObjectId | null = null
  let documentRecordId: Types.ObjectId | null = null

  try {
    const task = await Task.findOne({
      _id: validTaskId,
      ...accessFilter,
    })

    if (!task) {
      res.status(404).json({
        success: false,
        message: 'Task not found.',
      })
      return
    }

    const mimeType =
      file.mimetype as SupportedDocumentMimeType

    const extracted = await extractDocumentText(
      file.buffer,
      mimeType
    )

    const chunks = chunkDocumentText(extracted.text)

    if (chunks.length === 0) {
      res.status(400).json({
        success: false,
        message: 'The document contains no usable text.',
      })
      return
    }

    const originalName = sanitizeFilename(file.originalname)

    gridFsFileId = await uploadDocumentToGridFS(
      file.buffer,
      originalName,
      {
        workspaceId,
        uploadedBy: userId,
        mimeType,
      }
    )

    const document = await Document.create({
      workspaceId: membership.workspaceId,
      taskId: task._id,
      uploadedBy: currentUser._id,
      gridFsFileId: new Types.ObjectId(
        gridFsFileId.toString()
      ),
      originalName,
      mimeType,
      bytes: file.size,
      characterCount: extracted.characterCount,
      chunkCount: chunks.length,
      status: 'processing',
    })

    documentRecordId = document._id

    // Generate embeddings in small batches to limit request size.
    const embeddings: number[][] = []

    for (
      let start = 0;
      start < chunks.length;
      start += EMBEDDING_BATCH_SIZE
    ) {
      const batch = chunks.slice(
        start,
        start + EMBEDDING_BATCH_SIZE
      )

      const batchEmbeddings =
        await generateDocumentEmbeddings(
          batch.map((chunk) => chunk.text)
        )

      if (batchEmbeddings.length !== batch.length) {
        throw new Error(
          'Embedding count did not match the document chunk count.'
        )
      }

      embeddings.push(...batchEmbeddings)
    }

    // Store each chunk and its embedding in MongoDB.
    const chunkRecords = chunks.map((chunk, index) => {
      const embedding = embeddings[index]

      if (!embedding) {
        throw new Error(
          'A document chunk is missing its embedding.'
        )
      }

      return {
        workspaceId: membership.workspaceId,
        taskId: task._id,
        documentId: document._id,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        tokenEstimate: chunk.tokenEstimate,
        embedding,
      }
    })

    await DocumentChunk.insertMany(
      chunkRecords,
      {
        ordered: true,
      }
    )

    document.status = 'ready'
    await document.save()

    res.status(201).json({
      success: true,
      message: 'Document uploaded and indexed successfully.',
      data: {
        document: {
          id: document._id,
          taskId: document.taskId,
          originalName: document.originalName,
          mimeType: document.mimeType,
          bytes: document.bytes,
          characterCount: document.characterCount,
          chunkCount: document.chunkCount,
          status: document.status,
          createdAt: document.createdAt,
        },
      },
    })
  } catch (error) {
    // Attempt each cleanup independently.
    const cleanupErrors: unknown[] = []

    if (documentRecordId) {
      try {
        await DocumentChunk.deleteMany({
          workspaceId: membership.workspaceId,
          taskId: new Types.ObjectId(validTaskId),
          documentId: documentRecordId,
        })
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError)
      }
    }

    if (gridFsFileId) {
      try {
        await deleteDocumentFromGridFS(gridFsFileId)
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError)
      }
    }

    if (documentRecordId) {
      try {
        await Document.updateOne(
          {
            _id: documentRecordId,
            workspaceId: membership.workspaceId,
          },
          {
            $set: {
              status: 'failed',
            },
          }
        )
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError)
      }
    }

    if (cleanupErrors.length > 0) {
      console.error(
        'Document upload cleanup was incomplete.',
        cleanupErrors
      )
    }

    next(error)
  }
}

export const getTaskDocuments: RequestHandler = async (
  req,
  res,
  next
) => {
  const currentUser = req.user
  const membership = req.workspaceMembership
  const taskId = req.params.id
  const validTaskId =
    typeof taskId === 'string' ? taskId : undefined

  if (!currentUser) {
    res.status(401).json({
      success: false,
      message: 'Authentication required.',
    })
    return
  }

  if (!req.workspace || !membership) {
    res.status(403).json({
      success: false,
      message: 'Active workspace membership required.',
    })
    return
  }

  if (!validTaskId || !mongoose.isValidObjectId(validTaskId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid task ID.',
    })
    return
  }

  const accessFilter =
    membership.role === 'owner' ||
    membership.role === 'admin'
      ? { workspaceId: membership.workspaceId }
      : {
          workspaceId: membership.workspaceId,
          $or: [
            { createdBy: currentUser._id },
            { assignedTo: currentUser._id },
          ],
        }

  try {
    const task = await Task.findOne({
      _id: validTaskId,
      ...accessFilter,
    })

    if (!task) {
      res.status(404).json({
        success: false,
        message: 'Task not found.',
      })
      return
    }

    const documents = await Document.find({
      workspaceId: membership.workspaceId,
      taskId: task._id,
    })
      .select(
        '_id taskId originalName mimeType bytes characterCount chunkCount status createdAt'
      )
      .sort({ createdAt: -1 })
      .lean()

    res.status(200).json({
      success: true,
      data: {
        documents: documents.map((document) => ({
          id: document._id,
          taskId: document.taskId,
          originalName: document.originalName,
          mimeType: document.mimeType,
          bytes: document.bytes,
          characterCount: document.characterCount,
          chunkCount: document.chunkCount,
          status: document.status,
          createdAt: document.createdAt,
        })),
      },
    })
  } catch (error) {
    next(error)
  }
}
