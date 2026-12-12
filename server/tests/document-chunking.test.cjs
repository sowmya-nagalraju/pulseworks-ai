
const {
  chunkDocumentText,
} = require('../dist/services/documentChunkingService.js')

describe('Document chunking service', () => {
  test('rejects empty text', () => {
    expect(() => chunkDocumentText('   ')).toThrow(
      'Cannot create chunks from empty document text.'
    )
  })

  test('creates one chunk for short text', () => {
    const text = 'This is a short document.'

    const chunks = chunkDocumentText(text)

    expect(chunks).toHaveLength(1)
    expect(chunks[0].chunkIndex).toBe(0)
    expect(chunks[0].text).toBe(text)
    expect(chunks[0].tokenEstimate).toBeGreaterThan(0)
  })

  test('splits long text into bounded chunks', () => {
    const text = 'A'.repeat(10_000)

    const chunks = chunkDocumentText(text)

    expect(chunks.length).toBeGreaterThan(1)

    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(4_000)
    }
  })

  test('preserves overlap between consecutive chunks', () => {
    const text = 'A'.repeat(10_000)

    const chunks = chunkDocumentText(text)

    expect(chunks.length).toBeGreaterThan(1)

    for (let index = 1; index < chunks.length; index += 1) {
      const previous = chunks[index - 1]
      const current = chunks[index]

      expect(previous).toBeDefined()
      expect(current).toBeDefined()

      expect(previous.text.slice(-400)).toBe(
        current.text.slice(0, 400)
      )
    }
  })

  test('assigns sequential chunk indexes', () => {
    const text = 'A'.repeat(10_000)

    const chunks = chunkDocumentText(text)

    expect(chunks.map((chunk) => chunk.chunkIndex)).toEqual(
      chunks.map((_, index) => index)
    )
  })

  test('estimates at least one token per chunk', () => {
    const chunks = chunkDocumentText('Small text')

    expect(chunks[0].tokenEstimate).toBeGreaterThanOrEqual(1)
  })
})
