
import type { Request, Response } from 'express'

import { Task } from '../models/Task.js'
import { Document } from '../models/Document.js'
import { DocumentChunk } from '../models/DocumentChunk.js'

import {
  summarizeTaskWithAI,
  answerDocumentQuestionWithAI,
  OpenRouterError,
} from '../services/openRouterService.js'

import {
  generateQueryEmbedding,
} from '../services/embeddingService.js'

import {
  searchTaskDocumentChunks,
  VectorSearchError,
} from '../services/vectorSearchService.js'

export const summarizeTask = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const membership = req.workspaceMembership

    if (!req.workspace || !membership) {
      res.status(403).json({
        success: false,
        message: 'Active workspace membership required',
      })
      return
    }

    const { taskId } = req.body
    const workspaceId = membership.workspaceId

    const accessFilter =
      membership.role === 'owner' ||
      membership.role === 'admin'
        ? { workspaceId }
        : {
            workspaceId,
            $or: [
              { createdBy: req.user._id },
              { assignedTo: req.user._id },
            ],
          }

    const task = await Task.findOne({
      _id: taskId,
      ...accessFilter,
    }).lean()

    if (!task) {
      res.status(404).json({
        success: false,
        message: 'Task not found',
      })
      return
    }

    const summary = await summarizeTaskWithAI({
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate.toISOString().slice(0, 10),
    })

    res.status(200).json({
      success: true,
      message: 'Task summary generated successfully',
      data: {
        taskId: task._id,
        summary,
        model: 'AI',
      },
    })
  } catch (error) {
    if (error instanceof OpenRouterError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      })
      return
    }

    console.error('AI task summarization failed:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to generate task summary',
    })
  }
}

export const askDocument = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const membership = req.workspaceMembership

    if (!req.workspace || !membership) {
      res.status(403).json({
        success: false,
        message: 'Active workspace membership required',
      })
      return
    }

    const { taskId, question, topK } = req.body

    const workspaceObjectId = membership.workspaceId
    const workspaceId = workspaceObjectId.toString()

    const accessFilter =
      membership.role === 'owner' ||
      membership.role === 'admin'
        ? { workspaceId: workspaceObjectId }
        : {
            workspaceId: workspaceObjectId,
            $or: [
              { createdBy: req.user._id },
              { assignedTo: req.user._id },
            ],
          }

    // Verify that the user can access the requested task.
    const task = await Task.findOne({
      _id: taskId,
      ...accessFilter,
    }).lean()

    if (!task) {
      res.status(404).json({
        success: false,
        message: 'Task not found',
      })
      return
    }

    // Generate the question embedding using OpenRouter.
    const queryVector = await generateQueryEmbedding(question)

    // MongoDB applies workspace and task filters inside vector search.
    const matches = await searchTaskDocumentChunks(
      workspaceId,
      task._id.toString(),
      queryVector,
      topK ?? 5
    )

    if (matches.length === 0) {
      res.status(200).json({
        success: true,
        message: 'No relevant document information was found.',
        data: {
          taskId,
          question,
          answer:
            'I could not find relevant information in the documents attached to this task.',
          sources: [],
        },
      })
      return
    }

    // Defense in depth: verify every returned identifier against
    // the authenticated workspace and requested task.
    const validMatches = matches.filter((match) =>
      /^[a-fA-F0-9]{24}$/.test(match.id) &&
      /^[a-fA-F0-9]{24}$/.test(match.documentId) &&
      match.workspaceId === workspaceId &&
      match.taskId === task._id.toString() &&
      Number.isInteger(match.chunkIndex) &&
      match.chunkIndex >= 0
    )

    if (validMatches.length === 0) {
      res.status(200).json({
        success: true,
        message: 'No verified document information was found.',
        data: {
          taskId,
          question,
          answer:
            'I could not find verified document information for this task.',
          sources: [],
        },
      })
      return
    }

    const documentIds = [
      ...new Set(validMatches.map((match) => match.documentId)),
    ]

    // Confirm that every source document belongs to this workspace
    // and task and has completed processing successfully.
    const documents = await Document.find({
      _id: { $in: documentIds },
      workspaceId: workspaceObjectId,
      taskId: task._id,
      status: 'ready',
    })
      .select('_id originalName')
      .lean()

    const documentMap = new Map(
      documents.map((document) => [
        document._id.toString(),
        document,
      ])
    )

    const verifiedDocumentIds = documents.map(
      (document) => document._id
    )

    if (verifiedDocumentIds.length === 0) {
      res.status(200).json({
        success: true,
        message: 'No verified document information was found.',
        data: {
          taskId,
          question,
          answer:
            'I could not find verified document information for this task.',
          sources: [],
        },
      })
      return
    }

    // Retrieve the exact chunk records returned by vector search.
    // Never use vector metadata as the authoritative source text.
    const chunks = await DocumentChunk.find({
      _id: {
        $in: validMatches.map(
          (match) => match.id
        ),
      },
      workspaceId: workspaceObjectId,
      taskId: task._id,
      documentId: {
        $in: verifiedDocumentIds,
      },
    }).lean()

    const chunkMap = new Map(
      chunks.map((chunk) => [
        chunk._id.toString(),
        chunk,
      ])
    )

    // Preserve vector-search ranking while checking each chunk
    // against its verified parent document.
    const verifiedSources = validMatches.flatMap((match) => {
      const document = documentMap.get(match.documentId)
      const chunk = chunkMap.get(match.id)

      if (
        !document ||
        !chunk ||
        chunk.documentId.toString() !== match.documentId ||
        chunk.taskId.toString() !== task._id.toString() ||
        chunk.workspaceId.toString() !== workspaceId ||
        chunk.chunkIndex !== match.chunkIndex
      ) {
        return []
      }

      return [{
        sourceName: document.originalName,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
      }]
    })

    if (verifiedSources.length === 0) {
      res.status(200).json({
        success: true,
        message: 'No verified document information was found.',
        data: {
          taskId,
          question,
          answer:
            'I could not find verified document excerpts to answer this question.',
          sources: [],
        },
      })
      return
    }

    const answer = await answerDocumentQuestionWithAI(
      question,
      verifiedSources
    )

    res.status(200).json({
      success: true,
      message: 'Document question answered successfully.',
      data: {
        taskId,
        question,
        answer,
        sources: verifiedSources.map((source, index) => ({
          label: `Source ${index + 1}`,
          fileName: source.sourceName,
          chunkIndex: source.chunkIndex,
          excerpt: source.text,
        })),
      },
    })
  } catch (error) {
    if (error instanceof OpenRouterError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      })
      return
    }

    if (error instanceof VectorSearchError) {
      console.error('MongoDB document retrieval failed:', error)

      res.status(503).json({
        success: false,
        message: 'Document search is temporarily unavailable.',
      })
      return
    }

    console.error('AI document question failed:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to answer the document question.',
    })
  }
}
