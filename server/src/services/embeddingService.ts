
import { pipeline } from '@huggingface/transformers'
import { OpenRouterError } from './openRouterService.js'

export const EMBEDDING_MODEL =
  'onnx-community/all-MiniLM-L6-v2-ONNX'

export const EMBEDDING_DIMENSIONS = 384

const MAX_BATCH_SIZE = 32

type EmbeddingPipeline = (
  input: string | string[],
  options: {
    pooling: 'mean'
    normalize: true
  }
) => Promise<{
  data: ArrayLike<number>
  dims: number[]
}>

let extractorPromise: Promise<EmbeddingPipeline> | null = null

async function getExtractor(): Promise<EmbeddingPipeline> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const instance = await pipeline(
        'feature-extraction',
        EMBEDDING_MODEL
      )

      return instance as unknown as EmbeddingPipeline
    })().catch((error: unknown) => {
      extractorPromise = null
      console.error('Local embedding model initialization failed.')
      throw new OpenRouterError(
        'Local embedding model is unavailable. Please try again.',
        503
      )
    })
  }

  return extractorPromise
}

async function generateBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []

  const extractor = await getExtractor()

  let result: Awaited<ReturnType<EmbeddingPipeline>>

  try {
    result = await extractor(texts, {
      pooling: 'mean',
      normalize: true,
    })
  } catch {
    throw new OpenRouterError(
      'Local embedding generation failed. Please try again.',
      503
    )
  }

  if (
    !Array.isArray(result.dims) ||
    result.dims.length !== 2 ||
    result.dims[0] !== texts.length ||
    result.dims[1] !== EMBEDDING_DIMENSIONS ||
    result.data.length !== texts.length * EMBEDDING_DIMENSIONS
  ) {
    throw new OpenRouterError(
      'The local embedding model returned an invalid result.',
      502
    )
  }

  const values = Array.from(result.data)

  if (!values.every(Number.isFinite)) {
    throw new OpenRouterError(
      'The local embedding model returned invalid numeric values.',
      502
    )
  }

  return texts.map((_, index) => {
    const start = index * EMBEDDING_DIMENSIONS
    const vector = values.slice(
      start,
      start + EMBEDDING_DIMENSIONS
    )

    return vector
  })
}

export async function generateDocumentEmbeddings(
  texts: string[]
): Promise<number[][]> {
  if (!Array.isArray(texts)) {
    throw new OpenRouterError(
      'Embedding input must be an array.',
      400
    )
  }

  if (texts.length === 0) return []

  if (texts.some((text) => typeof text !== 'string' || !text.trim())) {
    throw new OpenRouterError(
      'Embedding input cannot contain empty text.',
      400
    )
  }

  const results: number[][] = []

  for (let index = 0; index < texts.length; index += MAX_BATCH_SIZE) {
    const batch = texts.slice(index, index + MAX_BATCH_SIZE)
    const embeddings = await generateBatch(batch)
    results.push(...embeddings)
  }

  return results
}

export async function generateQueryEmbedding(
  question: string
): Promise<number[]> {
  if (typeof question !== 'string' || !question.trim()) {
    throw new OpenRouterError(
      'Embedding input cannot contain empty text.',
      400
    )
  }

  const embeddings = await generateDocumentEmbeddings([question])
  const embedding = embeddings[0]

  if (!embedding) {
    throw new OpenRouterError(
      'The local embedding model returned no query vector.',
      502
    )
  }

  return embedding
}
