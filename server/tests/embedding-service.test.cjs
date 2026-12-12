
const mockPipeline = jest.fn()

jest.mock('@huggingface/transformers', () => ({
  pipeline: (...args) => mockPipeline(...args),
}))

describe('Local embedding service', () => {
  let service
  let OpenRouterError

  const DIMENSIONS = 384

  function createExtractorResult(texts, value = 0.25) {
    return {
      dims: [texts.length, DIMENSIONS],
      data: Array(texts.length * DIMENSIONS).fill(value),
    }
  }

  beforeEach(() => {
    jest.resetModules()
    mockPipeline.mockReset()

    jest.doMock('@huggingface/transformers', () => ({
      pipeline: (...args) => mockPipeline(...args),
    }))

    service = require('../dist/services/embeddingService.js')
    OpenRouterError = require(
      '../dist/services/openRouterService.js'
    ).OpenRouterError
  })

  test('uses the local model and 384 dimensions', () => {
    expect(service.EMBEDDING_MODEL).toBe(
      'onnx-community/all-MiniLM-L6-v2-ONNX'
    )

    expect(service.EMBEDDING_DIMENSIONS).toBe(384)
  })

  test('returns an empty array without loading the model', async () => {
    await expect(
      service.generateDocumentEmbeddings([])
    ).resolves.toEqual([])

    expect(mockPipeline).not.toHaveBeenCalled()
  })

  test('rejects empty text without loading the model', async () => {
    await expect(
      service.generateDocumentEmbeddings([
        'valid text',
        '   ',
      ])
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 400,
    })

    expect(mockPipeline).not.toHaveBeenCalled()
  })

  test('generates document embeddings using local inference', async () => {
    const extractor = jest.fn(async (texts) =>
      createExtractorResult(texts, 0.25)
    )

    mockPipeline.mockResolvedValue(extractor)

    const result = await service.generateDocumentEmbeddings([
      'First document chunk',
      'Second document chunk',
    ])

    expect(mockPipeline).toHaveBeenCalledWith(
      'feature-extraction',
      service.EMBEDDING_MODEL
    )

    expect(extractor).toHaveBeenCalledWith(
      ['First document chunk', 'Second document chunk'],
      { pooling: 'mean', normalize: true }
    )

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual(Array(DIMENSIONS).fill(0.25))
    expect(result[1]).toEqual(Array(DIMENSIONS).fill(0.25))
  })

  test('reuses the loaded model for subsequent requests', async () => {
    const extractor = jest.fn(async (texts) =>
      createExtractorResult(texts)
    )

    mockPipeline.mockResolvedValue(extractor)

    await service.generateQueryEmbedding('First question')
    await service.generateQueryEmbedding('Second question')

    expect(mockPipeline).toHaveBeenCalledTimes(1)
    expect(extractor).toHaveBeenCalledTimes(2)
  })

  test('generates a single query embedding', async () => {
    mockPipeline.mockResolvedValue(
      jest.fn(async (texts) =>
        createExtractorResult(texts, 0.5)
      )
    )

    const result = await service.generateQueryEmbedding(
      'What does this document explain?'
    )

    expect(result).toEqual(Array(DIMENSIONS).fill(0.5))
  })
  test('processes document chunks in batches of 4', async () => {
    const extractor = jest.fn(async (texts) =>
      createExtractorResult(texts, 0.1)
    )

    mockPipeline.mockResolvedValue(extractor)

    const texts = Array.from(
      { length: 9 },
      (_, index) => `Document chunk ${index + 1}`
    )

    const result = await service.generateDocumentEmbeddings(texts)

    expect(result).toHaveLength(9)
    expect(extractor).toHaveBeenCalledTimes(3)
    expect(extractor.mock.calls[0][0]).toHaveLength(4)
    expect(extractor.mock.calls[1][0]).toHaveLength(4)
    expect(extractor.mock.calls[2][0]).toHaveLength(1)
  })

  test('converts model initialization failures into safe errors', async () => {
    mockPipeline.mockRejectedValue(
      new Error('Internal model download detail')
    )

    await expect(
      service.generateQueryEmbedding('Test question')
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 503,
      message: 'Local embedding model is unavailable. Please try again.',
    })
  })

  test('converts inference failures into safe errors', async () => {
    mockPipeline.mockResolvedValue(
      jest.fn().mockRejectedValue(
        new Error('Internal inference detail')
      )
    )

    await expect(
      service.generateQueryEmbedding('Test question')
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 503,
      message: 'Local embedding generation failed. Please try again.',
    })
  })

  test('rejects incorrect output dimensions', async () => {
    mockPipeline.mockResolvedValue(
      jest.fn(async (texts) => ({
        dims: [texts.length, 128],
        data: Array(texts.length * 128).fill(0.1),
      }))
    )

    await expect(
      service.generateQueryEmbedding('Test question')
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 502,
    })
  })

  test('rejects non-finite embedding values', async () => {
    mockPipeline.mockResolvedValue(
      jest.fn(async (texts) => {
        const result = createExtractorResult(texts)
        result.data[10] = Number.NaN
        return result
      })
    )

    await expect(
      service.generateQueryEmbedding('Test question')
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 502,
    })
  })

  test('rejects non-array input', async () => {
    await expect(
      service.generateDocumentEmbeddings(null)
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 400,
    })
  })

  test('rejects an empty query', async () => {
    await expect(
      service.generateQueryEmbedding('   ')
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 400,
    })

    expect(mockPipeline).not.toHaveBeenCalled()
  })
})
