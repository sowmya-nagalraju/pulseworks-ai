
import mongoose, { Types } from 'mongoose'

import { DocumentChunk } from '../models/DocumentChunk.js'
import { EMBEDDING_DIMENSIONS } from './embeddingService.js'

export interface DocumentVectorMatch {
  id: string
  workspaceId: string
  taskId: string
  documentId: string
  chunkIndex: number
  score: number
}

export class VectorSearchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VectorSearchError'
  }
}

function cosineSimilarity(
  first: number[],
  second: number[]
): number {
  if (
    first.length !== EMBEDDING_DIMENSIONS ||
    second.length !== EMBEDDING_DIMENSIONS
  ) {
    throw new VectorSearchError(
      'An embedding has an invalid dimension.'
    )
  }

  let dotProduct = 0
  let firstMagnitude = 0
  let secondMagnitude = 0

  for (let index = 0; index < EMBEDDING_DIMENSIONS; index += 1) {
    const firstValue = first[index]
    const secondValue = second[index]

    if (
      typeof firstValue !== 'number' ||
      typeof secondValue !== 'number' ||
      !Number.isFinite(firstValue) ||
      !Number.isFinite(secondValue)
    ) {
      throw new VectorSearchError(
        'An embedding contains invalid numeric values.'
      )
    }

    dotProduct += firstValue * secondValue
    firstMagnitude += firstValue * firstValue
    secondMagnitude += secondValue * secondValue
  }

  if (firstMagnitude === 0 || secondMagnitude === 0) {
    return 0
  }

  return (
    dotProduct /
    (Math.sqrt(firstMagnitude) * Math.sqrt(secondMagnitude))
  )
}

export async function searchTaskDocumentChunks(
  workspaceId: string,
  taskId: string,
  queryVector: number[],
  limit = 5
): Promise<DocumentVectorMatch[]> {
  if (
    !mongoose.isValidObjectId(workspaceId) ||
    !mongoose.isValidObjectId(taskId)
  ) {
    throw new VectorSearchError(
      'Invalid workspace or task identifier.'
    )
  }

  if (
    !Array.isArray(queryVector) ||
    queryVector.length !== EMBEDDING_DIMENSIONS ||
    !queryVector.every(
      (value) =>
        typeof value === 'number' &&
        Number.isFinite(value)
    )
  ) {
    throw new VectorSearchError(
      'The query embedding has an invalid dimension or value.'
    )
  }

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 8
  ) {
    throw new VectorSearchError(
      'The requested result limit is invalid.'
    )
  }

  try {
    const workspaceObjectId = new Types.ObjectId(workspaceId)
    const taskObjectId = new Types.ObjectId(taskId)

    // Scope the database query before calculating similarity.
    // Chunks from other workspaces or tasks are never retrieved.
    const chunks = await DocumentChunk.find({
      workspaceId: workspaceObjectId,
      taskId: taskObjectId,
    })
      .select({
        _id: 1,
        workspaceId: 1,
        taskId: 1,
        documentId: 1,
        chunkIndex: 1,
        embedding: 1,
      })
      .lean()

    const matches: DocumentVectorMatch[] = chunks.map((chunk) => {
      if (
        !chunk.workspaceId ||
        !chunk.taskId ||
        !chunk.documentId ||
        !Number.isInteger(chunk.chunkIndex) ||
        chunk.chunkIndex < 0
      ) {
        throw new VectorSearchError(
          'A stored document chunk has incomplete metadata.'
        )
      }

      const score = cosineSimilarity(
        chunk.embedding,
        queryVector
      )

      return {
        id: chunk._id.toString(),
        workspaceId: chunk.workspaceId.toString(),
        taskId: chunk.taskId.toString(),
        documentId: chunk.documentId.toString(),
        chunkIndex: chunk.chunkIndex,
        score,
      }
    })

    return matches
      .sort((first, second) => second.score - first.score)
      .slice(0, limit)
  } catch (error) {
    if (error instanceof VectorSearchError) {
      throw error
    }

    console.error(
      'MongoDB document similarity search failed:',
      error
    )

    throw new VectorSearchError(
      'Document vector search is temporarily unavailable.'
    )
  }
}
