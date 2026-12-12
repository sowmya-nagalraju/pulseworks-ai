
jest.mock('../dist/config/env.js', () => ({
  env: {
    OPENROUTER_API_KEY: 'test-key',
    CLIENT_URL: 'http://localhost:5173',
    OPENROUTER_MODEL: 'test-model',
  },
}))

const {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  generateDocumentEmbeddings,
  generateQueryEmbedding,
} = require('../dist/services/embeddingService.js')

const {
  OpenRouterError,
} = require('../dist/services/openRouterService.js')

function createVector(value) {
  return Array(EMBEDDING_DIMENSIONS).fill(value)
}

function createResponse({
  status = 200,
  ok = true,
  data,
  jsonError,
} = {}) {
  return {
    status,
    ok,
    json: jest.fn().mockImplementation(async () => {
      if (jsonError) throw jsonError
      return data
    }),
  }
}

describe('Embedding service', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    global.fetch = jest.fn()
  })

  afterEach(() => {
    global.fetch = originalFetch
    jest.restoreAllMocks()
  })

  test('returns an empty array without making a request for empty input', async () => {
    await expect(generateDocumentEmbeddings([]))
      .resolves.toEqual([])

    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('rejects input containing empty text without making a request', async () => {
    await expect(
      generateDocumentEmbeddings(['valid text', '   '])
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 400,
    })

    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('generates document embeddings with the configured model and dimensions', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        data: {
          data: [
            { index: 0, embedding: createVector(0.25) },
            { index: 1, embedding: createVector(0.75) },
          ],
        },
      })
    )

    const result = await generateDocumentEmbeddings([
      'First document chunk',
      'Second document chunk',
    ])

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual(createVector(0.25))
    expect(result[1]).toEqual(createVector(0.75))

    expect(global.fetch).toHaveBeenCalledTimes(1)

    const [url, options] = global.fetch.mock.calls[0]

    expect(url).toBe(
      'https://openrouter.ai/api/v1/embeddings'
    )

    expect(options.method).toBe('POST')
    expect(options.headers.Authorization).toBe('Bearer test-key')

    const body = JSON.parse(options.body)

    expect(body.model).toBe(EMBEDDING_MODEL)
    expect(body.input).toEqual([
      'First document chunk',
      'Second document chunk',
    ])
    expect(body.encoding_format).toBe('float')
    expect(EMBEDDING_DIMENSIONS).toBe(1536)
  })

  test('sorts returned vectors by their original input index', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        data: {
          data: [
            { index: 1, embedding: createVector(0.8) },
            { index: 0, embedding: createVector(0.2) },
          ],
        },
      })
    )

    const result = await generateDocumentEmbeddings([
      'First',
      'Second',
    ])

    expect(result[0]).toEqual(createVector(0.2))
    expect(result[1]).toEqual(createVector(0.8))
  })

  test('generates a single query embedding', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        data: {
          data: [
            { index: 0, embedding: createVector(0.5) },
          ],
        },
      })
    )

    const result = await generateQueryEmbedding(
      'What does this document explain?'
    )

    expect(result).toEqual(createVector(0.5))
  })

  test('rejects provider rate limits with HTTP 429', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        status: 429,
        ok: false,
        data: { error: { message: 'Rate limited' } },
      })
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      name: 'OpenRouterError',
      statusCode: 429,
      providerStatusCode: 429,
    })
  })

  test('preserves provider HTTP 402 without exposing provider details', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        status: 402,
        ok: false,
        data: {
          error: {
            message: 'Private provider billing diagnostic',
          },
        },
      })
    )

    try {
      await generateQueryEmbedding('test question')
      throw new Error('Expected embedding request to fail')
    } catch (error) {
      expect(error).toBeInstanceOf(OpenRouterError)
      expect(error.statusCode).toBe(502)
      expect(error.providerStatusCode).toBe(402)
      expect(error.message).not.toContain(
        'Private provider billing diagnostic'
      )
    }
  })

  test('preserves other provider HTTP status codes', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        status: 503,
        ok: false,
        data: { error: { message: 'Provider unavailable' } },
      })
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 502,
      providerStatusCode: 503,
    })
  })

  test('rejects invalid JSON responses', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        jsonError: new SyntaxError('Invalid JSON'),
      })
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 502,
    })
  })

  test('rejects an unexpected number of vectors', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        data: { data: [] },
      })
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 502,
    })
  })

  test('rejects vectors with incorrect dimensions', async () => {
    global.fetch.mockResolvedValue(
      createResponse({
        data: {
          data: [
            { index: 0, embedding: [0.1, 0.2] },
          ],
        },
      })
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 502,
    })
  })

  test('rejects non-finite vector values', async () => {
    const vector = createVector(0.1)
    vector[10] = Number.NaN

    global.fetch.mockResolvedValue(
      createResponse({
        data: {
          data: [{ index: 0, embedding: vector }],
        },
      })
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 502,
    })
  })

  test('rejects a failed network connection', async () => {
    global.fetch.mockRejectedValue(
      new Error('Network unavailable')
    )

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 502,
      message: 'Unable to connect to the embedding service.',
    })
  })

  test('converts request timeouts into HTTP 504 errors', async () => {
    const timeout = new Error('Request timed out')
    timeout.name = 'TimeoutError'

    global.fetch.mockRejectedValue(timeout)

    await expect(
      generateQueryEmbedding('test question')
    ).rejects.toMatchObject({
      statusCode: 504,
      message: 'Embedding generation timed out. Please try again.',
    })
  })
})
