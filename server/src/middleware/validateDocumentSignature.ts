
import type { RequestHandler } from 'express'
import { fileTypeFromBuffer } from 'file-type'
import * as yauzl from 'yauzl'
import type { Entry, ZipFile } from 'yauzl'
import type { SupportedDocumentMimeType } from '../services/documentExtractionService.js'

const MAX_DOCX_ENTRIES = 2_000
const MAX_DOCX_UNCOMPRESSED_SIZE = 20 * 1024 * 1024
const MAX_DOCX_ENTRY_SIZE = 10 * 1024 * 1024

const REQUIRED_DOCX_ENTRIES = new Set([
  '[Content_Types].xml',
  '_rels/.rels',
  'word/document.xml',
])

function invalidDocument(message: string, status = 415) {
  return Object.assign(new Error(message), { status })
}

function isSafeEntryName(name: string): boolean {
  return (
    name.length > 0 &&
    !name.startsWith('/') &&
    !name.includes('\\') &&
    !name.split('/').includes('..') &&
    yauzl.validateFileName(name) === null
  )
}

async function consumeEntry(
  zipFile: ZipFile,
  entry: Entry,
  remainingBytes: number
): Promise<number> {
  const stream = await zipFile.openReadStreamPromise(entry)
  let consumedBytes = 0

  for await (const chunk of stream) {
    consumedBytes += chunk.length

    if (
      consumedBytes > entry.uncompressedSize ||
      consumedBytes > remainingBytes
    ) {
      stream.destroy()
      throw invalidDocument(
        'The DOCX archive exceeds the allowed uncompressed size.',
        413
      )
    }
  }

  if (consumedBytes !== entry.uncompressedSize) {
    throw invalidDocument(
      'The DOCX archive contains an invalid entry size.'
    )
  }

  return consumedBytes
}

async function validateDocxArchive(buffer: Buffer): Promise<boolean> {
  let zipFile: ZipFile | undefined

  try {
    zipFile = await yauzl.fromBufferPromise(buffer, {
      lazyEntries: true,
      autoClose: true,
      decodeStrings: true,
      validateEntrySizes: true,
      strictFileNames: true,
    })

    if (
      zipFile.entryCount === 0 ||
      zipFile.entryCount > MAX_DOCX_ENTRIES
    ) {
      return false
    }

    const requiredEntries = new Set(REQUIRED_DOCX_ENTRIES)
    let totalUncompressedSize = 0
    let processedEntries = 0

    for await (const entry of zipFile.eachEntry()) {
      processedEntries += 1

      if (processedEntries > MAX_DOCX_ENTRIES) {
        return false
      }

      if (!isSafeEntryName(entry.fileName)) {
        return false
      }

      if (entry.fileName.endsWith('/')) {
        continue
      }

      if (
        entry.isEncrypted() ||
        !entry.canDecodeFileData() ||
        !Number.isSafeInteger(entry.uncompressedSize) ||
        entry.uncompressedSize < 0 ||
        entry.uncompressedSize > MAX_DOCX_ENTRY_SIZE
      ) {
        return false
      }

      totalUncompressedSize += entry.uncompressedSize

      if (totalUncompressedSize > MAX_DOCX_UNCOMPRESSED_SIZE) {
        return false
      }

      requiredEntries.delete(entry.fileName)

      await consumeEntry(
        zipFile,
        entry,
        MAX_DOCX_UNCOMPRESSED_SIZE - (
          totalUncompressedSize - entry.uncompressedSize
        )
      )
    }

    return (
      processedEntries === zipFile.entryCount &&
      requiredEntries.size === 0
    )
  } catch {
    return false
  } finally {
    zipFile?.close()
  }
}

export const validateDocumentSignature: RequestHandler = async (
  req,
  _res,
  next
) => {
  try {
    const file = req.file

    if (!file) {
      next()
      return
    }

    const declaredType = file.mimetype as SupportedDocumentMimeType

    if (declaredType === 'text/plain') {
      const text = new TextDecoder('utf-8', {
        fatal: true,
      }).decode(file.buffer)

      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) {
        next(
          invalidDocument(
            'The uploaded TXT file contains invalid text data.'
          )
        )
        return
      }

      next()
      return
    }

    const detected = await fileTypeFromBuffer(file.buffer)

    if (!detected) {
      next(
        invalidDocument(
          'The uploaded file has an invalid document signature.'
        )
      )
      return
    }

    if (
      declaredType === 'application/pdf' &&
      detected.mime !== 'application/pdf'
    ) {
      next(
        invalidDocument(
          'The file content does not match its PDF extension.'
        )
      )
      return
    }

    if (
      declaredType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      if (detected.mime !== 'application/zip') {
        next(
          invalidDocument(
            'The file content does not match its DOCX extension.'
          )
        )
        return
      }

      const validDocx = await validateDocxArchive(file.buffer)

      if (!validDocx) {
        next(
          invalidDocument(
            'The uploaded ZIP archive is not a valid DOCX document.'
          )
        )
        return
      }
    }

    next()
  } catch {
    next(
      invalidDocument(
        'Unable to validate the uploaded document.'
      )
    )
  }
}
