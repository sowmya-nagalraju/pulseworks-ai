
const mockTaskFindOne = jest.fn()
const mockDocumentFind = jest.fn()
const mockDocumentChunkFind = jest.fn()

const mockGenerateQueryEmbedding = jest.fn()
const mockSearchTaskDocumentChunks = jest.fn()
const mockAnswerDocumentQuestionWithAI = jest.fn()
const mockSummarizeTaskWithAI = jest.fn()

jest.mock('../dist/models/Task.js', () => ({
  Task: {
    findOne: mockTaskFindOne,
  },
}))

jest.mock('../dist/models/Document.js', () => ({
  Document: {
    find: mockDocumentFind,
  },
}))

jest.mock('../dist/models/DocumentChunk.js', () => ({
  DocumentChunk: {
    find: mockDocumentChunkFind,
  },
}))

jest.mock('../dist/services/embeddingService.js', () => ({
  generateQueryEmbedding: mockGenerateQueryEmbedding,
}))

jest.mock('../dist/services/vectorSearchService.js', () => {
  class VectorSearchError extends Error {
    constructor(message) {
      super(message)
      this.name = 'VectorSearchError'
    }
  }

  return {
    searchTaskDocumentChunks: mockSearchTaskDocumentChunks,
    VectorSearchError,
  }
})

jest.mock('../dist/services/openRouterService.js', () => {
  class OpenRouterError extends Error {
    constructor(message, statusCode) {
      super(message)
      this.name = 'OpenRouterError'
      this.statusCode = statusCode
    }
  }

  return {
    summarizeTaskWithAI: mockSummarizeTaskWithAI,
    answerDocumentQuestionWithAI: mockAnswerDocumentQuestionWithAI,
    OpenRouterError,
  }
})

const mongoose = require('mongoose')

const {
  askDocument,
} = require('../dist/controllers/aiController.js')

const {
  OpenRouterError,
} = require('../dist/services/openRouterService.js')

const {
  VectorSearchError,
} = require('../dist/services/vectorSearchService.js')

const workspaceId = new mongoose.Types.ObjectId()
const foreignWorkspaceId = new mongoose.Types.ObjectId()
const userId = new mongoose.Types.ObjectId()
const taskId = new mongoose.Types.ObjectId()
const documentId = new mongoose.Types.ObjectId()
const chunkId = new mongoose.Types.ObjectId()

const queryVector = Array(1536).fill(0.1)

const sampleQuestion = 'What does the document say about project deadlines?'

const sampleExcerpt =
  'The project deadline is 30 December 2026.'

const sampleAnswer =
  'The document states that the project deadline is 30 December 2026.'

let mockTask
let mockDocument
let mockChunk

function createRequest(overrides = {}) {
  return {
    body: {
      taskId: taskId.toString(),
      question: sampleQuestion,
      topK: 5,
    },

    user: {
      _id: userId,
    },

    workspace: {
      _id: workspaceId,
    },

    workspaceMembership: {
      workspaceId,
      role: 'owner',
    },

    ...overrides,
  }
}

function createResponse() {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  }

  res.status.mockReturnValue(res)

  return res
}

function configureTask(task = mockTask) {
  const lean = jest.fn().mockResolvedValue(task)

  mockTaskFindOne.mockReturnValue({
    lean,
  })

  return lean
}

function configureDocuments(documents = [mockDocument]) {
  const lean = jest.fn().mockResolvedValue(documents)

  const select = jest.fn().mockReturnValue({
    lean,
  })

  mockDocumentFind.mockReturnValue({
    select,
  })

  return { select, lean }
}

function configureChunks(chunks = [mockChunk]) {
  const lean = jest.fn().mockResolvedValue(chunks)

  mockDocumentChunkFind.mockReturnValue({
    lean,
  })

  return lean
}

function createMatch(overrides = {}) {
  return {
    id: chunkId.toString(),
    workspaceId: workspaceId.toString(),
    taskId: taskId.toString(),
    documentId: documentId.toString(),
    chunkIndex: 0,
    score: 0.95,
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()

  mockTask = {
    _id: taskId,
    title: 'Project planning',
  }

  mockDocument = {
    _id: documentId,
    originalName: 'project-plan.txt',
  }

  mockChunk = {
    _id: chunkId,
    workspaceId,
    taskId,
    documentId,
    chunkIndex: 0,
    text: sampleExcerpt,
  }

  configureTask()
  configureDocuments()
  configureChunks()

  mockGenerateQueryEmbedding.mockResolvedValue(queryVector)

  mockSearchTaskDocumentChunks.mockResolvedValue([
    createMatch(),
  ])

  mockAnswerDocumentQuestionWithAI.mockResolvedValue(
    sampleAnswer
  )

  mockSummarizeTaskWithAI.mockResolvedValue('Summary')
})

describe('askDocument', () => {
  test('rejects requests without authentication', async () => {
    const req = createRequest({
      user: undefined,
    })

    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(401)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Authentication required',
    })

    expect(mockTaskFindOne).not.toHaveBeenCalled()
    expect(mockGenerateQueryEmbedding).not.toHaveBeenCalled()
  })

  test('rejects requests without active workspace membership', async () => {
    const req = createRequest({
      workspaceMembership: undefined,
    })

    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(403)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Active workspace membership required',
    })

    expect(mockTaskFindOne).not.toHaveBeenCalled()
  })

  test('rejects requests without an active workspace', async () => {
    const req = createRequest({
      workspace: undefined,
    })

    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(mockGenerateQueryEmbedding).not.toHaveBeenCalled()
  })

  test('returns 404 when the requested task is inaccessible', async () => {
    configureTask(null)

    const req = createRequest({
      workspaceMembership: {
        workspaceId,
        role: 'member',
      },
    })

    const res = createResponse()

    await askDocument(req, res)

    expect(mockTaskFindOne).toHaveBeenCalledWith({
      _id: taskId.toString(),
      workspaceId,
      $or: [
        { createdBy: userId },
        { assignedTo: userId },
      ],
    })

    expect(res.status).toHaveBeenCalledWith(404)

    expect(mockGenerateQueryEmbedding).not.toHaveBeenCalled()
    expect(mockSearchTaskDocumentChunks).not.toHaveBeenCalled()
    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('allows workspace owners to access tasks within their workspace', async () => {
    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(mockTaskFindOne).toHaveBeenCalledWith({
      _id: taskId.toString(),
      workspaceId,
    })

    expect(res.status).toHaveBeenCalledWith(200)
  })

  test('generates a question embedding and searches the requested task', async () => {
    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(mockGenerateQueryEmbedding).toHaveBeenCalledWith(
      sampleQuestion
    )

    expect(mockSearchTaskDocumentChunks).toHaveBeenCalledWith(
      workspaceId.toString(),
      taskId.toString(),
      queryVector,
      5
    )
  })

  test('uses the requested topK value', async () => {
    const req = createRequest({
      body: {
        taskId: taskId.toString(),
        question: sampleQuestion,
        topK: 3,
      },
    })

    const res = createResponse()

    await askDocument(req, res)

    expect(mockSearchTaskDocumentChunks).toHaveBeenCalledWith(
      workspaceId.toString(),
      taskId.toString(),
      queryVector,
      3
    )
  })

  test('returns a safe answer when no relevant chunks are found', async () => {
    mockSearchTaskDocumentChunks.mockResolvedValue([])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'No relevant document information was found.',
      data: {
        taskId: taskId.toString(),
        question: sampleQuestion,
        answer:
          'I could not find relevant information in the documents attached to this task.',
        sources: [],
      },
    })

    expect(mockDocumentFind).not.toHaveBeenCalled()
    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('rejects vector matches belonging to another workspace', async () => {
    mockSearchTaskDocumentChunks.mockResolvedValue([
      createMatch({
        workspaceId: foreignWorkspaceId.toString(),
      }),
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockDocumentFind).not.toHaveBeenCalled()
    expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('rejects vector matches belonging to another task', async () => {
    mockSearchTaskDocumentChunks.mockResolvedValue([
      createMatch({
        taskId: new mongoose.Types.ObjectId().toString(),
      }),
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockDocumentFind).not.toHaveBeenCalled()
    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('rejects vector matches with invalid identifiers', async () => {
    mockSearchTaskDocumentChunks.mockResolvedValue([
      createMatch({
        id: 'invalid-chunk-id',
      }),
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockDocumentFind).not.toHaveBeenCalled()
    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('fetches only ready documents within the requested workspace and task', async () => {
    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(mockDocumentFind).toHaveBeenCalledWith({
      _id: {
        $in: [documentId.toString()],
      },
      workspaceId,
      taskId,
      status: 'ready',
    })

    expect(mockDocumentFind().select).toHaveBeenCalledWith(
      '_id originalName'
    )
  })

  test('does not answer from documents that are not ready', async () => {
    configureDocuments([])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()

    expect(res.json.mock.calls[0][0].data.sources).toEqual([])
  })

  test('retrieves authoritative chunk text using scoped identifiers', async () => {
    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(mockDocumentChunkFind).toHaveBeenCalledWith({
      _id: {
        $in: [chunkId.toString()],
      },
      workspaceId,
      taskId,
      documentId: {
        $in: [documentId],
      },
    })
  })

  test('does not answer using a chunk with mismatched workspace metadata', async () => {
    configureChunks([
      {
        ...mockChunk,
        workspaceId: foreignWorkspaceId,
      },
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
    expect(res.json.mock.calls[0][0].data.sources).toEqual([])
  })

  test('does not answer using a chunk with mismatched document metadata', async () => {
    configureChunks([
      {
        ...mockChunk,
        documentId: new mongoose.Types.ObjectId(),
      },
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('does not answer using a chunk with mismatched chunk index', async () => {
    configureChunks([
      {
        ...mockChunk,
        chunkIndex: 9,
      },
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(200)

    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('generates an answer using only verified source excerpts', async () => {
    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(mockAnswerDocumentQuestionWithAI).toHaveBeenCalledWith(
      sampleQuestion,
      [
        {
          sourceName: 'project-plan.txt',
          chunkIndex: 0,
          text: sampleExcerpt,
        },
      ]
    )

    expect(res.status).toHaveBeenCalledWith(200)

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Document question answered successfully.',
      data: {
        taskId: taskId.toString(),
        question: sampleQuestion,
        answer: sampleAnswer,
        sources: [
          {
            label: 'Source 1',
            fileName: 'project-plan.txt',
            chunkIndex: 0,
            excerpt: sampleExcerpt,
          },
        ],
      },
    })
  })

  test('preserves vector-search ranking when preparing verified sources', async () => {
    const secondDocumentId = new mongoose.Types.ObjectId()
    const secondChunkId = new mongoose.Types.ObjectId()

    const firstMatch = createMatch({
      chunkIndex: 0,
    })

    const secondMatch = createMatch({
      id: secondChunkId.toString(),
      documentId: secondDocumentId.toString(),
      chunkIndex: 1,
      score: 0.8,
    })

    mockSearchTaskDocumentChunks.mockResolvedValue([
      firstMatch,
      secondMatch,
    ])

    configureDocuments([
      mockDocument,
      {
        _id: secondDocumentId,
        originalName: 'additional-notes.txt',
      },
    ])

    configureChunks([
      mockChunk,
      {
        _id: secondChunkId,
        workspaceId,
        taskId,
        documentId: secondDocumentId,
        chunkIndex: 1,
        text: 'Additional verified project notes.',
      },
    ])

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(mockAnswerDocumentQuestionWithAI).toHaveBeenCalledWith(
      sampleQuestion,
      [
        {
          sourceName: 'project-plan.txt',
          chunkIndex: 0,
          text: sampleExcerpt,
        },
        {
          sourceName: 'additional-notes.txt',
          chunkIndex: 1,
          text: 'Additional verified project notes.',
        },
      ]
    )

    expect(res.status).toHaveBeenCalledWith(200)
  })

  test('returns the OpenRouter service error status', async () => {
    mockGenerateQueryEmbedding.mockRejectedValue(
      new OpenRouterError('Embedding service unavailable.', 503)
    )

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(503)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Embedding service unavailable.',
    })

    expect(mockSearchTaskDocumentChunks).not.toHaveBeenCalled()
  })

  test('returns 503 when MongoDB vector search fails', async () => {
    mockSearchTaskDocumentChunks.mockRejectedValue(
      new VectorSearchError('Search unavailable.')
    )

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(503)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Document search is temporarily unavailable.',
    })

    expect(mockAnswerDocumentQuestionWithAI).not.toHaveBeenCalled()
  })

  test('returns the OpenRouter answer-generation error status', async () => {
    mockAnswerDocumentQuestionWithAI.mockRejectedValue(
      new OpenRouterError('Answer generation failed.', 429)
    )

    const req = createRequest()
    const res = createResponse()

    await askDocument(req, res)

    expect(res.status).toHaveBeenCalledWith(429)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Answer generation failed.',
    })
  })

  test('returns a generic error for unexpected failures', async () => {
    mockGenerateQueryEmbedding.mockRejectedValue(
      new Error('Unexpected internal failure.')
    )

    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    const req = createRequest()
    const res = createResponse()

    try {
      await askDocument(req, res)

      expect(res.status).toHaveBeenCalledWith(500)

      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: 'Unable to answer the document question.',
      })
    } finally {
      consoleError.mockRestore()
    }
  })
})
