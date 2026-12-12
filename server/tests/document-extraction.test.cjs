jest.mock('file-type', () => ({
  fileTypeFromBuffer: jest.fn(async (buffer) => {
    if (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4B
    ) {
      return { mime: 'application/zip' }
    }

    if (buffer.subarray(0, 5).toString() === '%PDF-') {
      return { mime: 'application/pdf' }
    }

    return undefined
  }),
}))

const mockPdfParseGetInfo = jest.fn()
const mockPdfParseGetText = jest.fn()
const mockPdfParseDestroy = jest.fn()

jest.mock('pdf-parse', () => ({
  PDFParse: jest.fn().mockImplementation(() => ({
    getInfo: (...args) => mockPdfParseGetInfo(...args),
    getText: (...args) => mockPdfParseGetText(...args),
    destroy: (...args) => mockPdfParseDestroy(...args),
  })),
}))
const JSZip = require('jszip')

const {
  extractDocumentText,
  DocumentExtractionError,
} = require('../dist/services/documentExtractionService.js')

const {
  validateDocumentSignature,
} = require('../dist/middleware/validateDocumentSignature.js')

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

async function createDocx(overrides = {}) {
  const zip = new JSZip()

  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
  )

  zip.file(
    '_rels/.rels',
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
  )

  zip.file(
    'word/document.xml',
    '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>PulseWorks document test</w:t></w:r></w:p></w:body></w:document>'
  )

  for (const [name, content] of Object.entries(overrides)) {
    zip.file(name, content)
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
  })
}

async function runValidator(buffer, mimetype) {
  let receivedError

  const req = {
    file: {
      buffer,
      mimetype,
    },
  }

  const next = (error) => {
    receivedError = error
  }

  await validateDocumentSignature(req, {}, next)

  return receivedError
}

describe('Document extraction service', () => {
  beforeEach(() => {
    mockPdfParseGetInfo.mockReset()
    mockPdfParseGetText.mockReset()
    mockPdfParseDestroy.mockReset()
  })
  test('extracts and normalizes UTF-8 TXT content', async () => {
    const buffer = Buffer.from(
      '  PulseWorks   document\r\n\r\n\r\nRAG testing  ',
      'utf8'
    )

    const result = await extractDocumentText(buffer, 'text/plain')

    expect(result).toEqual({
      text: 'PulseWorks document\n\nRAG testing',
      format: 'txt',
      characterCount: 'PulseWorks document\n\nRAG testing'.length,
    })
  })

  test('rejects an empty document', async () => {
    await expect(
      extractDocumentText(Buffer.alloc(0), 'text/plain')
    ).rejects.toBeInstanceOf(DocumentExtractionError)
  })

  test('rejects invalid UTF-8 TXT content', async () => {
    const invalidUtf8 = Buffer.from([0xC3, 0x28])

    await expect(
      extractDocumentText(invalidUtf8, 'text/plain')
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
    })
  })

  test('rejects TXT files larger than 4 MB before decoding', async () => {
    const oversizedBuffer = Buffer.alloc(
      4 * 1024 * 1024 + 1,
      0x61
    )

    await expect(
      extractDocumentText(oversizedBuffer, 'text/plain')
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
      message: 'TXT files cannot exceed 4 MB.',
      statusCode: 413,
    })
  })

  test('extracts text from a valid PDF document', async () => {
    mockPdfParseGetInfo.mockResolvedValue({ total: 2 })
    mockPdfParseGetText.mockResolvedValue({
      text: 'PulseWorks PDF document',
    })
    mockPdfParseDestroy.mockResolvedValue(undefined)

    const result = await extractDocumentText(
      Buffer.from('%PDF-test'),
      'application/pdf'
    )

    expect(result).toEqual({
      text: 'PulseWorks PDF document',
      format: 'pdf',
      characterCount: 'PulseWorks PDF document'.length,
    })

    expect(mockPdfParseGetText).toHaveBeenCalledWith({
      first: 100,
    })
    expect(mockPdfParseDestroy).toHaveBeenCalledTimes(1)
  })

  test('rejects a PDF with an invalid page count', async () => {
    mockPdfParseGetInfo.mockResolvedValue({ total: 0 })
    mockPdfParseDestroy.mockResolvedValue(undefined)

    await expect(
      extractDocumentText(
        Buffer.from('%PDF-test'),
        'application/pdf'
      )
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
      message: 'The PDF has an invalid page count.',
    })

    expect(mockPdfParseGetText).not.toHaveBeenCalled()
    expect(mockPdfParseDestroy).toHaveBeenCalledTimes(1)
  })

  test('rejects PDF documents exceeding 100 pages', async () => {
    mockPdfParseGetInfo.mockResolvedValue({ total: 101 })
    mockPdfParseDestroy.mockResolvedValue(undefined)

    await expect(
      extractDocumentText(
        Buffer.from('%PDF-test'),
        'application/pdf'
      )
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
      message: 'PDF documents cannot exceed 100 pages.',
      statusCode: 413,
    })

    expect(mockPdfParseGetText).not.toHaveBeenCalled()
    expect(mockPdfParseDestroy).toHaveBeenCalledTimes(1)
  })

  test('destroys the PDF parser when text extraction fails', async () => {
    mockPdfParseGetInfo.mockResolvedValue({ total: 1 })
    mockPdfParseGetText.mockRejectedValue(
      new Error('PDF parsing failed')
    )
    mockPdfParseDestroy.mockResolvedValue(undefined)

    await expect(
      extractDocumentText(
        Buffer.from('%PDF-test'),
        'application/pdf'
      )
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
    })

    expect(mockPdfParseDestroy).toHaveBeenCalledTimes(1)
  })
  test('rejects unsupported document formats', async () => {
    await expect(
      extractDocumentText(
        Buffer.from('legacy document'),
        'application/msword'
      )
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
      message: 'Unsupported document format.',
    })
  })

  test('extracts text from a valid DOCX document', async () => {
    const buffer = await createDocx()

    const result = await extractDocumentText(buffer, DOCX_MIME)

    expect(result.format).toBe('docx')
    expect(result.text).toContain('PulseWorks document test')
    expect(result.characterCount).toBe(result.text.length)
  })

  test('rejects a DOCX document with no extractable text', async () => {
    const zip = new JSZip()

    zip.file('[Content_Types].xml', '<Types />')
    zip.file('_rels/.rels', '<Relationships />')
    zip.file('word/document.xml', '<w:document />')

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
    })

    await expect(
      extractDocumentText(buffer, DOCX_MIME)
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
    })
  })
})

describe('Document signature validation middleware', () => {
  test('accepts a structurally valid DOCX archive', async () => {
    const buffer = await createDocx()

    const error = await runValidator(buffer, DOCX_MIME)

    expect(error).toBeUndefined()
  })

  test('rejects a ZIP archive missing required DOCX entries', async () => {
    const zip = new JSZip()
    zip.file('unrelated.txt', 'This is not a DOCX document.')

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
    })

    const error = await runValidator(buffer, DOCX_MIME)

    expect(error).toBeDefined()
    expect(error.message).toContain('not a valid DOCX')
    expect(error.status).toBe(415)
  })

  test('rejects a non-ZIP file declared as DOCX', async () => {
    const buffer = Buffer.from('This is not a ZIP archive.')

    const error = await runValidator(buffer, DOCX_MIME)

    expect(error).toBeDefined()
    expect(error.status).toBe(415)
  })

  test('accepts valid UTF-8 TXT content', async () => {
    const buffer = Buffer.from('Valid document text.', 'utf8')

    const error = await runValidator(buffer, 'text/plain')

    expect(error).toBeUndefined()
  })

  test('rejects invalid UTF-8 TXT content', async () => {
    const buffer = Buffer.from([0xC3, 0x28])

    const error = await runValidator(buffer, 'text/plain')

    expect(error).toBeDefined()
    expect(error.status).toBe(415)
  })

  test('rejects TXT content containing prohibited control characters', async () => {
    const buffer = Buffer.from('Invalid\u0001document', 'utf8')

    const error = await runValidator(buffer, 'text/plain')

    expect(error).toBeDefined()
    expect(error.message).toContain('invalid text data')
  })
})


