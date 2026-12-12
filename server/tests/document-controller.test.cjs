
const mockTaskFindOne = jest.fn()

const mockDocumentCreate = jest.fn()
const mockDocumentFind = jest.fn()
const mockDocumentUpdateOne = jest.fn()

const mockDocumentChunkInsertMany = jest.fn()
const mockDocumentChunkDeleteMany = jest.fn()

const mockExtractDocumentText = jest.fn()
const mockChunkDocumentText = jest.fn()

const mockUploadDocumentToGridFS = jest.fn()
const mockDeleteDocumentFromGridFS = jest.fn()

const mockGenerateDocumentEmbeddings = jest.fn()

jest.mock('../dist/models/Task.js', () => ({
  Task: {
    findOne: mockTaskFindOne,
  },
}))

jest.mock('../dist/models/Document.js', () => ({
  Document: {
    create: mockDocumentCreate,
    find: mockDocumentFind,
    updateOne: mockDocumentUpdateOne,
  },
}))

jest.mock('../dist/models/DocumentChunk.js', () => ({
  DocumentChunk: {
    insertMany: mockDocumentChunkInsertMany,
    deleteMany: mockDocumentChunkDeleteMany,
  },
}))

jest.mock('../dist/services/documentExtractionService.js', () => ({
  extractDocumentText: mockExtractDocumentText,
}))

jest.mock('../dist/services/documentChunkingService.js', () => ({
  chunkDocumentText: mockChunkDocumentText,
}))

jest.mock('../dist/services/gridFsDocumentService.js', () => ({
  uploadDocumentToGridFS: mockUploadDocumentToGridFS,
  deleteDocumentFromGridFS: mockDeleteDocumentFromGridFS,
}))

jest.mock('../dist/services/embeddingService.js', () => ({
  generateDocumentEmbeddings: mockGenerateDocumentEmbeddings,
}))

const mongoose = require('mongoose')

const {
  uploadTaskDocument,
  getTaskDocuments,
} = require('../dist/controllers/documentController.js')

const workspaceId = new mongoose.Types.ObjectId()
const userId = new mongoose.Types.ObjectId()
const taskId = new mongoose.Types.ObjectId()
const documentId = new mongoose.Types.ObjectId()
const gridFsFileId = new mongoose.Types.ObjectId()

const sampleChunk = {
  chunkIndex: 0,
  text: 'This is test document content.',
  tokenEstimate: 8,
}

const sampleEmbedding = Array(1536).fill(0.1)

let mockDocumentRecord
let mockDocumentQuery

function createRequest(overrides = {}) {
  return {
    params: {
      id: taskId.toString(),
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

    file: {
      buffer: Buffer.from('test document content'),
      originalname: 'test-document.txt',
      mimetype: 'text/plain',
      size: 21,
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

beforeEach(() => {
  jest.clearAllMocks()

  mockDocumentRecord = {
    _id: documentId,
    taskId,
    originalName: 'test-document.txt',
    mimeType: 'text/plain',
    bytes: 21,
    characterCount: 21,
    chunkCount: 1,
    status: 'processing',
    createdAt: new Date('2026-12-12T00:00:00.000Z'),
    save: jest.fn().mockResolvedValue(undefined),
  }
  mockDocumentQuery = {
    select: jest.fn(),
    sort: jest.fn(),
    lean: jest.fn(),
  }

  mockDocumentQuery.select.mockReturnThis()
  mockDocumentQuery.sort.mockReturnThis()
  mockDocumentQuery.lean.mockResolvedValue([])

mockDocumentQuery.select.mockReturnThis()
mockDocumentQuery.sort.mockReturnThis()

  mockTaskFindOne.mockResolvedValue({
    _id: taskId,
  })

  mockDocumentCreate.mockResolvedValue(mockDocumentRecord)
  mockDocumentUpdateOne.mockResolvedValue({
    modifiedCount: 1,
  })
  mockDocumentFind.mockReturnValue(mockDocumentQuery)

mockDocumentQuery.lean.mockResolvedValue([
  {
    _id: documentId,
    taskId,
    originalName: 'test-document.txt',
    mimeType: 'text/plain',
    bytes: 21,
    characterCount: 21,
    chunkCount: 1,
    status: 'ready',
    createdAt: new Date('2026-12-12T00:00:00.000Z'),
    text: 'PRIVATE DOCUMENT CONTENT',
    embedding: sampleEmbedding,
    gridFsFileId,
  },
])

  mockDocumentChunkInsertMany.mockResolvedValue([])
  mockDocumentChunkDeleteMany.mockResolvedValue({
    deletedCount: 0,
  })

  mockExtractDocumentText.mockResolvedValue({
    text: 'This is test document content.',
    characterCount: 21,
  })

  mockChunkDocumentText.mockReturnValue([
    sampleChunk,
  ])

  mockUploadDocumentToGridFS.mockResolvedValue(gridFsFileId)
  mockDeleteDocumentFromGridFS.mockResolvedValue(undefined)

  mockGenerateDocumentEmbeddings.mockResolvedValue([
    sampleEmbedding,
  ])
})

describe('uploadTaskDocument', () => {
  test('rejects requests without authentication', async () => {
    const req = createRequest({
      user: undefined,
    })

    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Authentication required.',
    })

    expect(mockTaskFindOne).not.toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
  })

  test('rejects requests without active workspace membership', async () => {
    const req = createRequest({
      workspaceMembership: undefined,
    })

    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(res.status).toHaveBeenCalledWith(403)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Active workspace membership required.',
    })

    expect(mockTaskFindOne).not.toHaveBeenCalled()
  })

  test('rejects invalid task IDs', async () => {
    const req = createRequest({
      params: {
        id: 'invalid-task-id',
      },
    })

    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Invalid task ID.',
    })

    expect(mockTaskFindOne).not.toHaveBeenCalled()
  })

  test('rejects requests without an uploaded file', async () => {
    const req = createRequest({
      file: undefined,
    })

    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Please select a document to upload.',
    })

    expect(mockTaskFindOne).not.toHaveBeenCalled()
  })

  test('rejects tasks the current user cannot access', async () => {
    mockTaskFindOne.mockResolvedValue(null)

    const req = createRequest({
      workspaceMembership: {
        workspaceId,
        role: 'member',
      },
    })

    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(mockTaskFindOne).toHaveBeenCalledWith({
      _id: taskId.toString(),
      workspaceId,
      $or: [
        { createdBy: userId },
        { assignedTo: userId },
      ],
    })

    expect(res.status).toHaveBeenCalledWith(404)

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Task not found.',
    })

    expect(mockGenerateDocumentEmbeddings).not.toHaveBeenCalled()
    expect(mockUploadDocumentToGridFS).not.toHaveBeenCalled()
  })

  test('uploads, embeds, and stores an authorized document in MongoDB', async () => {
    const req = createRequest()
    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(mockExtractDocumentText).toHaveBeenCalledWith(
      req.file.buffer,
      'text/plain'
    )

    expect(mockChunkDocumentText).toHaveBeenCalledWith(
      'This is test document content.'
    )

    expect(mockUploadDocumentToGridFS).toHaveBeenCalledWith(
      req.file.buffer,
      'test-document.txt',
      {
        workspaceId: workspaceId.toString(),
        uploadedBy: userId.toString(),
        mimeType: 'text/plain',
      }
    )

    expect(mockDocumentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId,
        taskId,
        uploadedBy: userId,
        originalName: 'test-document.txt',
        mimeType: 'text/plain',
        status: 'processing',
      })
    )

    expect(mockGenerateDocumentEmbeddings).toHaveBeenCalledWith([
      sampleChunk.text,
    ])

    expect(mockDocumentChunkInsertMany).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          workspaceId,
          taskId,
          documentId,
          chunkIndex: 0,
          text: sampleChunk.text,
          tokenEstimate: sampleChunk.tokenEstimate,
          embedding: sampleEmbedding,
        }),
      ],
      {
        ordered: true,
      }
    )

    expect(mockDocumentRecord.status).toBe('ready')
    expect(mockDocumentRecord.save).toHaveBeenCalledTimes(1)

    expect(res.status).toHaveBeenCalledWith(201)

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        message: 'Document uploaded and indexed successfully.',
        data: expect.objectContaining({
          document: expect.objectContaining({
            id: documentId,
            status: 'ready',
            chunkCount: 1,
          }),
        }),
      })
    )

    expect(next).not.toHaveBeenCalled()
  })

  test('cleans up MongoDB chunks and GridFS when embedding generation fails', async () => {
    const embeddingError = new Error(
      'Embedding generation failed.'
    )

    mockGenerateDocumentEmbeddings.mockRejectedValue(
      embeddingError
    )

    const req = createRequest()
    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(mockDocumentChunkDeleteMany).toHaveBeenCalledWith({
      workspaceId,
      taskId,
      documentId,
    })

    expect(mockDeleteDocumentFromGridFS).toHaveBeenCalledWith(
      gridFsFileId
    )

    expect(mockDocumentUpdateOne).toHaveBeenCalledWith(
      {
        _id: documentId,
        workspaceId,
      },
      {
        $set: {
          status: 'failed',
        },
      }
    )

    expect(next).toHaveBeenCalledWith(embeddingError)
    expect(res.status).not.toHaveBeenCalled()
  })

  test('cleans up GridFS and document when MongoDB chunk insertion fails', async () => {
    const insertionError = new Error(
      'MongoDB chunk insertion failed.'
    )

    mockDocumentChunkInsertMany.mockRejectedValue(
      insertionError
    )

    const req = createRequest()
    const res = createResponse()
    const next = jest.fn()

    await uploadTaskDocument(req, res, next)

    expect(mockDocumentChunkInsertMany).toHaveBeenCalled()

    expect(mockDocumentChunkDeleteMany).toHaveBeenCalledWith({
      workspaceId,
      taskId,
      documentId,
    })

    expect(mockDeleteDocumentFromGridFS).toHaveBeenCalledWith(
      gridFsFileId
    )

    expect(mockDocumentUpdateOne).toHaveBeenCalledWith(
      {
        _id: documentId,
        workspaceId,
      },
      {
        $set: {
          status: 'failed',
        },
      }
    )

    expect(next).toHaveBeenCalledWith(insertionError)
    expect(res.status).not.toHaveBeenCalled()
  })

  test('continues cleanup when MongoDB chunk deletion fails', async () => {
    const insertionError = new Error(
      'MongoDB chunk insertion failed.'
    )

    const cleanupError = new Error(
      'MongoDB chunk cleanup failed.'
    )

    mockDocumentChunkInsertMany.mockRejectedValue(
      insertionError
    )

    mockDocumentChunkDeleteMany.mockRejectedValue(
      cleanupError
    )

    const req = createRequest()
    const res = createResponse()
    const next = jest.fn()

    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    try {
      await uploadTaskDocument(req, res, next)

      expect(mockDeleteDocumentFromGridFS).toHaveBeenCalledWith(
        gridFsFileId
      )

      expect(mockDocumentUpdateOne).toHaveBeenCalledWith(
        {
          _id: documentId,
          workspaceId,
        },
        {
          $set: {
            status: 'failed',
          },
        }
      )

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Document upload cleanup was incomplete.',
        [cleanupError]
      )

      expect(next).toHaveBeenCalledWith(insertionError)
      expect(res.status).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('getTaskDocuments', () => {
  test('rejects requests without authentication', async () => {
    const req = createRequest({ user: undefined })
    const res = createResponse()
    const next = jest.fn()

    await getTaskDocuments(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(mockTaskFindOne).not.toHaveBeenCalled()
    expect(mockDocumentFind).not.toHaveBeenCalled()
  })

  test('rejects requests without workspace membership', async () => {
    const req = createRequest({
      workspaceMembership: undefined,
    })
    const res = createResponse()
    const next = jest.fn()

    await getTaskDocuments(req, res, next)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(mockDocumentFind).not.toHaveBeenCalled()
  })

  test('returns only metadata for documents belonging to the authorized task', async () => {
    const req = createRequest()
    const res = createResponse()
    const next = jest.fn()

    await getTaskDocuments(req, res, next)

    expect(mockTaskFindOne).toHaveBeenCalledWith({
      _id: taskId.toString(),
      workspaceId,
    })

    expect(mockDocumentFind).toHaveBeenCalledWith({
      workspaceId,
      taskId,
    })

    expect(mockDocumentQuery.select).toHaveBeenCalledWith(
      '_id taskId originalName mimeType bytes characterCount chunkCount status createdAt'
    )

    expect(mockDocumentQuery.sort).toHaveBeenCalledWith({
      createdAt: -1,
    })

    expect(res.status).toHaveBeenCalledWith(200)

    const response = res.json.mock.calls[0][0]

    expect(response.success).toBe(true)
    expect(response.data.documents).toHaveLength(1)

    expect(response.data.documents[0]).toEqual({
      id: documentId,
      taskId,
      originalName: 'test-document.txt',
      mimeType: 'text/plain',
      bytes: 21,
      characterCount: 21,
      chunkCount: 1,
      status: 'ready',
      createdAt: new Date('2026-12-12T00:00:00.000Z'),
    })

    expect(response.data.documents[0]).not.toHaveProperty('text')
    expect(response.data.documents[0]).not.toHaveProperty('embedding')
    expect(response.data.documents[0]).not.toHaveProperty('gridFsFileId')

    expect(next).not.toHaveBeenCalled()
  })

  test('rejects tasks the current member cannot access', async () => {
    mockTaskFindOne.mockResolvedValue(null)

    const req = createRequest({
      workspaceMembership: {
        workspaceId,
        role: 'member',
      },
    })

    const res = createResponse()
    const next = jest.fn()

    await getTaskDocuments(req, res, next)

    expect(mockTaskFindOne).toHaveBeenCalledWith({
      _id: taskId.toString(),
      workspaceId,
      $or: [
        { createdBy: userId },
        { assignedTo: userId },
      ],
    })

    expect(res.status).toHaveBeenCalledWith(404)
    expect(mockDocumentFind).not.toHaveBeenCalled()
  })
})