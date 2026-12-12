
const mockDocumentChunkFind = jest.fn()
const mockDocumentChunkAggregate = jest.fn()

jest.mock('../dist/models/DocumentChunk.js', () => ({
  DocumentChunk: {
    find: mockDocumentChunkFind,
    aggregate: mockDocumentChunkAggregate,
  },
}))

jest.mock('../dist/services/embeddingService.js', () => ({
  EMBEDDING_DIMENSIONS: 1536,
}))

const mongoose = require('mongoose')

const {
  searchTaskDocumentChunks,
  VectorSearchError,
} = require('../dist/services/vectorSearchService.js')

const DIMENSIONS = 1536

const workspaceId = new mongoose.Types.ObjectId().toString()
const taskId = new mongoose.Types.ObjectId().toString()
const documentId = new mongoose.Types.ObjectId().toString()

function createVector(first, second = 0) {
  const vector = Array(DIMENSIONS).fill(0)
  vector[0] = first
  vector[1] = second
  return vector
}

function createChunk({
  id = new mongoose.Types.ObjectId(),
  workspace = workspaceId,
  task = taskId,
  document = documentId,
  chunkIndex = 0,
  embedding = createVector(1),
} = {}) {
  return {
    _id: id,
    workspaceId: new mongoose.Types.ObjectId(workspace),
    taskId: new mongoose.Types.ObjectId(task),
    documentId: new mongoose.Types.ObjectId(document),
    chunkIndex,
    embedding,
  }
}

function configureRows(rows = []) {
  const mockLean = jest.fn().mockResolvedValue(rows)
  const mockSelect = jest.fn().mockReturnValue({
    lean: mockLean,
  })

  mockDocumentChunkFind.mockReturnValue({
    select: mockSelect,
  })

  return { mockSelect, mockLean }
}

describe('MongoDB document vector search', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    configureRows()
  })

  describe('workspace and task isolation', () => {
    test('queries only the requested workspace and task', async () => {
      const rows = [
        createChunk({ chunkIndex: 0 }),
        createChunk({ chunkIndex: 1 }),
      ]

      configureRows(rows)

      await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1)
      )

      expect(mockDocumentChunkFind).toHaveBeenCalledTimes(1)

      const filter = mockDocumentChunkFind.mock.calls[0][0]

      expect(filter).toEqual({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        taskId: new mongoose.Types.ObjectId(taskId),
      })

      expect(filter).not.toHaveProperty('documentId')
    })

    test('returns only the chunks supplied by the scoped database query', async () => {
      const rows = [
        createChunk({ chunkIndex: 0 }),
        createChunk({ chunkIndex: 1 }),
      ]

      configureRows(rows)

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1)
      )

      expect(results).toHaveLength(2)

      for (const result of results) {
        expect(result.workspaceId).toBe(workspaceId)
        expect(result.taskId).toBe(taskId)
      }
    })

    test('does not execute a MongoDB aggregate vector-search pipeline', async () => {
      await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1)
      )

      expect(mockDocumentChunkAggregate).not.toHaveBeenCalled()
    })
  })

  describe('cosine similarity ranking', () => {
    test('ranks chunks by descending cosine similarity', async () => {
      configureRows([
        createChunk({
          chunkIndex: 2,
          embedding: createVector(0, 1),
        }),
        createChunk({
          chunkIndex: 1,
          embedding: createVector(0.8, 0.6),
        }),
        createChunk({
          chunkIndex: 0,
          embedding: createVector(1, 0),
        }),
      ])

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1, 0)
      )

      expect(results.map((item) => item.chunkIndex)).toEqual([
        0,
        1,
        2,
      ])

      expect(results[0].score).toBeCloseTo(1)
      expect(results[1].score).toBeCloseTo(0.8)
      expect(results[2].score).toBeCloseTo(0)
    })

    test('returns zero similarity for a zero-magnitude stored vector', async () => {
      configureRows([
        createChunk({
          embedding: createVector(0, 0),
        }),
      ])

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1)
      )

      expect(results[0].score).toBe(0)
    })

    test('returns zero similarity for a zero-magnitude query vector', async () => {
      configureRows([
        createChunk({
          embedding: createVector(1),
        }),
      ])

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(0)
      )

      expect(results[0].score).toBe(0)
    })
  })

  describe('result limits', () => {
    test('returns only the requested number of highest-ranked chunks', async () => {
      configureRows(
        Array.from({ length: 6 }, (_, index) =>
          createChunk({
            chunkIndex: index,
            embedding: createVector(6 - index),
          })
        )
      )

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1),
        3
      )

      expect(results).toHaveLength(3)
      expect(results.map((item) => item.chunkIndex)).toEqual([
        0,
        1,
        2,
      ])
    })

    test('accepts the maximum supported result limit of eight', async () => {
      configureRows(
        Array.from({ length: 9 }, (_, index) =>
          createChunk({ chunkIndex: index })
        )
      )

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1),
        8
      )

      expect(results).toHaveLength(8)
    })
  })

  describe('input validation', () => {
    test('rejects an invalid workspace identifier', async () => {
      await expect(
        searchTaskDocumentChunks(
          'invalid-workspace',
          taskId,
          createVector(1)
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })

    test('rejects an invalid task identifier', async () => {
      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          'invalid-task',
          createVector(1)
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })

    test('rejects a query vector with the wrong dimension', async () => {
      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          [1, 0, 0]
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })

    test('rejects a query vector containing non-finite values', async () => {
      const invalidVector = createVector(1)
      invalidVector[10] = Number.NaN

      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          invalidVector
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })

    test('rejects a result limit below one', async () => {
      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1),
          0
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })

    test('rejects a result limit greater than eight', async () => {
      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1),
          9
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })

    test('rejects a fractional result limit', async () => {
      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1),
          2.5
        )
      ).rejects.toThrow(VectorSearchError)

      expect(mockDocumentChunkFind).not.toHaveBeenCalled()
    })
  })

  describe('stored vector validation', () => {
    test('rejects a stored vector with an invalid dimension', async () => {
      configureRows([
        createChunk({
          embedding: [1, 0, 0],
        }),
      ])

      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1)
        )
      ).rejects.toThrow(VectorSearchError)
    })

    test('rejects a stored vector containing non-finite values', async () => {
      const invalidVector = createVector(1)
      invalidVector[100] = Number.POSITIVE_INFINITY

      configureRows([
        createChunk({
          embedding: invalidVector,
        }),
      ])

      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1)
        )
      ).rejects.toThrow(VectorSearchError)
    })

    test('rejects chunks with incomplete metadata', async () => {
      configureRows([
        {
          _id: new mongoose.Types.ObjectId(),
          workspaceId: null,
          taskId: new mongoose.Types.ObjectId(taskId),
          documentId: new mongoose.Types.ObjectId(documentId),
          chunkIndex: 0,
          embedding: createVector(1),
        },
      ])

      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1)
        )
      ).rejects.toThrow(VectorSearchError)
    })

    test('rejects a negative chunk index', async () => {
      configureRows([
        createChunk({ chunkIndex: -1 }),
      ])

      await expect(
        searchTaskDocumentChunks(
          workspaceId,
          taskId,
          createVector(1)
        )
      ).rejects.toThrow(VectorSearchError)
    })
  })

  describe('result metadata', () => {
    test('returns identifiers, chunk index, and similarity score', async () => {
      const id = new mongoose.Types.ObjectId()
      const document = new mongoose.Types.ObjectId()

      configureRows([
        createChunk({
          id,
          document,
          chunkIndex: 4,
          embedding: createVector(1),
        }),
      ])

      const results = await searchTaskDocumentChunks(
        workspaceId,
        taskId,
        createVector(1)
      )

      expect(results[0]).toEqual({
        id: id.toString(),
        workspaceId,
        taskId,
        documentId: document.toString(),
        chunkIndex: 4,
        score: 1,
      })
    })
  })
})
