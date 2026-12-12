
jest.mock('../dist/config/env.js', () => ({
  env: {
    OPENROUTER_API_KEY: 'test-key',
    OPENROUTER_MODEL: 'test-model',
    CLIENT_URL: 'http://localhost:5173',
  },
}))

const {
  errorMiddleware,
} = require('../dist/middleware/errorMiddleware.js')

const {
  OpenRouterError,
} = require('../dist/services/openRouterService.js')

function createResponse() {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  }

  res.status.mockReturnValue(res)

  return res
}

describe('Error middleware', () => {
  let res

  beforeEach(() => {
    res = createResponse()
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('preserves OpenRouter 502 status without exposing details', () => {
    const error = new OpenRouterError(
      'Provider internal diagnostic',
      502
    )

    errorMiddleware(error, {}, res, jest.fn())

    expect(res.status).toHaveBeenCalledWith(502)
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal server error.',
    })

    expect(JSON.stringify(res.json.mock.calls))
      .not.toContain('Provider internal diagnostic')
  })

  test('preserves OpenRouter 429 rate-limit status', () => {
    const error = new OpenRouterError(
      'Rate limited',
      429
    )

    errorMiddleware(error, {}, res, jest.fn())

    expect(res.status).toHaveBeenCalledWith(429)
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Rate limited',
    })
  })

  test('preserves OpenRouter 504 timeout status', () => {
    const error = new OpenRouterError(
      'Provider timeout',
      504
    )

    errorMiddleware(error, {}, res, jest.fn())

    expect(res.status).toHaveBeenCalledWith(504)
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal server error.',
    })
  })

  test('keeps ordinary unexpected errors as generic 500 responses', () => {
    errorMiddleware(
      new Error('Sensitive internal information'),
      {},
      res,
      jest.fn()
    )

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal server error.',
    })
  })
})
