
import { env } from '../config/env.js'
import { OpenRouterError } from './openRouterService.js'

export const EMBEDDING_MODEL = 'openai/text-embedding-3-small'
export const EMBEDDING_DIMENSIONS = 1536

interface EmbeddingResponse {
  error?: {
    message?: string
  }
  data?: Array<{
    index: number
    embedding: number[]
  }>
}

async function requestEmbeddings(
  input: string[]
): Promise<number[][]> {
  if (input.length === 0) {
    return []
  }

  if (input.some((text) => !text.trim())) {
    throw new OpenRouterError(
      'Embedding input cannot contain empty text.',
      400
    )
  }

  let response: Response

  try {
    response = await fetch(
      'https://openrouter.ai/api/v1/embeddings',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': env.CLIENT_URL,
          'X-OpenRouter-Title': 'PulseWorks AI',
        },
        body: JSON.stringify({
          model: EMBEDDING_MODEL,
          input,
          encoding_format: 'float',
        }),
        signal: AbortSignal.timeout(60000),
      }
    )
  } catch (error) {
    if (
      error instanceof Error &&
      (
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
      )
    ) {
      throw new OpenRouterError(
        'Embedding generation timed out. Please try again.',
        504
      )
    }

    throw new OpenRouterError(
      'Unable to connect to the embedding service.',
      502
    )
  }

  let data: EmbeddingResponse

  try {
    data = await response.json() as EmbeddingResponse
  } catch {
    throw new OpenRouterError(
      'The embedding service returned an invalid response.',
      502
    )
  }

  if (!response.ok || data.error) {
    throw new OpenRouterError(
      response.status === 429
        ? 'The embedding service is rate-limited. Please try again later.'
        : 'The embedding service could not process the document.',
      response.status === 429 ? 429 : 502,
      response.status
    )
  }

  if (!Array.isArray(data.data) || data.data.length !== input.length) {
    throw new OpenRouterError(
      'The embedding service returned an unexpected number of vectors.',
      502
    )
  }

  const ordered = [...data.data].sort(
    (a, b) => a.index - b.index
  )

  return ordered.map((item, index) => {
    if (
      item.index !== index ||
      !Array.isArray(item.embedding) ||
      item.embedding.length !== EMBEDDING_DIMENSIONS ||
      !item.embedding.every(
        (value) =>
          typeof value === 'number' &&
          Number.isFinite(value)
      )
    ) {
      throw new OpenRouterError(
        'The embedding service returned an invalid vector.',
        502
      )
    }

    return item.embedding
  })
}

export async function generateDocumentEmbeddings(
  texts: string[]
): Promise<number[][]> {
  return requestEmbeddings(texts)
}

export async function generateQueryEmbedding(
  question: string
): Promise<number[]> {
  const embeddings = await requestEmbeddings([question])

  const embedding = embeddings[0]

  if (!embedding) {
    throw new OpenRouterError(
      'The embedding service returned no query vector.',
      502
    )
  }

  return embedding
}
