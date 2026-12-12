
export interface TextChunk {
  chunkIndex: number
  text: string
  tokenEstimate: number
}

const MAX_CHUNK_CHARACTERS = 4_000
const CHUNK_OVERLAP_CHARACTERS = 400

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4))
}

export function chunkDocumentText(
  input: string
): TextChunk[] {
  const text = input.trim()

  if (!text) {
    throw new Error('Cannot create chunks from empty document text.')
  }

  const chunks: TextChunk[] = []
  let start = 0

  while (start < text.length) {
    let end = Math.min(
      start + MAX_CHUNK_CHARACTERS,
      text.length
    )

    if (end < text.length) {
      const paragraphBoundary = text.lastIndexOf('\n\n', end)

      if (paragraphBoundary > start + MAX_CHUNK_CHARACTERS * 0.6) {
        end = paragraphBoundary
      } else {
        const sentenceBoundary = text.lastIndexOf('. ', end)

        if (sentenceBoundary > start + MAX_CHUNK_CHARACTERS * 0.6) {
          end = sentenceBoundary + 1
        }
      }
    }

    const chunkText = text.slice(start, end).trim()

    if (chunkText) {
      chunks.push({
        chunkIndex: chunks.length,
        text: chunkText,
        tokenEstimate: estimateTokens(chunkText),
      })
    }

    if (end >= text.length) {
      break
    }

    const nextStart = Math.max(
      end - CHUNK_OVERLAP_CHARACTERS,
      start + 1
    )

    start = nextStart
  }

  return chunks
}
