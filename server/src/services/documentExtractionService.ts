
import mammoth from 'mammoth'
import { PDFParse } from 'pdf-parse'

const MAX_EXTRACTED_TEXT_LENGTH = 1_000_000
const MAX_TEXT_FILE_BYTES = 4 * 1024 * 1024
const MAX_PDF_PAGES = 100

export type SupportedDocumentMimeType =
  | 'application/pdf'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  | 'text/plain'

export interface ExtractedDocument {
  text: string
  format: 'pdf' | 'docx' | 'txt'
  characterCount: number
}

export class DocumentExtractionError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message)
    this.name = 'DocumentExtractionError'
  }
}

function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function validateExtractedText(text: string): string {
  const normalized = normalizeText(text)

  if (!normalized) {
    throw new DocumentExtractionError(
      'The uploaded document contains no extractable text.'
    )
  }

  if (normalized.length > MAX_EXTRACTED_TEXT_LENGTH) {
    throw new DocumentExtractionError(
      'The extracted document text exceeds the allowed limit.',
      413
    )
  }

  return normalized
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({
    data: buffer,
    stopAtErrors: true,
    isEvalSupported: false,
    enableXfa: false,
  })

  try {
    const info = await parser.getInfo()

    if (
      !Number.isSafeInteger(info.total) ||
      info.total < 1
    ) {
      throw new DocumentExtractionError(
        'The PDF has an invalid page count.'
      )
    }

    if (info.total > MAX_PDF_PAGES) {
      throw new DocumentExtractionError(
        `PDF documents cannot exceed ${MAX_PDF_PAGES} pages.`,
        413
      )
    }

    const result = await parser.getText({
      first: MAX_PDF_PAGES,
    })

    return result.text
  } finally {
    await parser.destroy()
  }
}

export async function extractDocumentText(
  buffer: Buffer,
  mimeType: SupportedDocumentMimeType
): Promise<ExtractedDocument> {
  if (!buffer.length) {
    throw new DocumentExtractionError(
      'The uploaded document is empty.'
    )
  }

  try {
    let extractedText: string
    let format: ExtractedDocument['format']

    switch (mimeType) {
      case 'application/pdf': {
        extractedText = await extractPdfText(buffer)
        format = 'pdf'
        break
      }

      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
        const result = await mammoth.extractRawText({
          buffer,
        })

        extractedText = result.value
        format = 'docx'
        break
      }

      case 'text/plain': {
        if (buffer.length > MAX_TEXT_FILE_BYTES) {
          throw new DocumentExtractionError(
            'TXT files cannot exceed 4 MB.',
            413
          )
        }

        extractedText = new TextDecoder('utf-8', {
          fatal: true,
        }).decode(buffer)

        format = 'txt'
        break
      }

      default:
        throw new DocumentExtractionError(
          'Unsupported document format.'
        )
    }

    const text = validateExtractedText(extractedText)

    return {
      text,
      format,
      characterCount: text.length,
    }
  } catch (error) {
    if (error instanceof DocumentExtractionError) {
      throw error
    }

    throw new DocumentExtractionError(
      'Unable to extract text from this document. Please check that the file is valid.'
    )
  }
}
