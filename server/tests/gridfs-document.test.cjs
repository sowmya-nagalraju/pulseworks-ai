const mongoose = require('mongoose')
const path = require('node:path')

require('dotenv').config({
  path: path.resolve(__dirname, '../.env'),
  quiet: true,
})

const {
  uploadDocumentToGridFS,
  getDocumentFromGridFS,
  deleteDocumentFromGridFS,
} = require('../dist/services/gridFsDocumentService.js')

const testUri = process.env.MONGODB_TEST_URI

if (!testUri) {
  throw new Error(
    'MONGODB_TEST_URI is required. GridFS tests will not use MONGODB_URI.'
  )
}

let parsedUri

try {
  parsedUri = new URL(testUri)
} catch {
  throw new Error('MONGODB_TEST_URI is not a valid MongoDB URI.')
}

const databaseName = decodeURIComponent(
  parsedUri.pathname.replace(/^\/+/, '')
)

if (
  parsedUri.protocol !== 'mongodb:' ||
  parsedUri.hostname !== '127.0.0.1' ||
  parsedUri.port !== '27017' ||
  databaseName !== 'pulseworks_integration_test'
) {
  throw new Error(
    'Unsafe test database. Expected local pulseworks_integration_test.'
  )
}

const testMetadata = {
  workspaceId: new mongoose.Types.ObjectId().toString(),
  uploadedBy: new mongoose.Types.ObjectId().toString(),
  mimeType: 'text/plain',
}

const testContent = Buffer.from(
  'PulseWorks GridFS integration test document.',
  'utf8'
)

let uploadedFileId = null

beforeAll(async () => {
  await mongoose.connect(testUri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    runtimeAdapters: {
      os: require('node:os'),
    },
  })

  if (
    mongoose.connection.name !== 'pulseworks_integration_test' ||
    mongoose.connection.host !== '127.0.0.1'
  ) {
    await mongoose.disconnect()
    throw new Error('Connected database failed the safety verification.')
  }
})

afterAll(async () => {
  try {
    if (uploadedFileId && mongoose.connection.readyState === 1) {
      await deleteDocumentFromGridFS(uploadedFileId)
    }
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
  }
})

describe('GridFS document storage', () => {
  test('rejects an empty document', async () => {
    await expect(
      uploadDocumentToGridFS(Buffer.alloc(0), 'empty.txt', testMetadata)
    ).rejects.toThrow('Cannot store an empty document.')
  })

  test('uploads, downloads, verifies metadata and deletes a document', async () => {
    uploadedFileId = await uploadDocumentToGridFS(
      testContent,
      'gridfs-integration-test.txt',
      testMetadata
    )

    expect(uploadedFileId).toBeInstanceOf(mongoose.Types.ObjectId)

    const fileRecord = await mongoose.connection.db
      .collection('documents.files')
      .findOne({ _id: uploadedFileId })

    expect(fileRecord).not.toBeNull()
    expect(fileRecord.filename).toBe('gridfs-integration-test.txt')
    expect(fileRecord.metadata).toMatchObject(testMetadata)

    const downloadStream = getDocumentFromGridFS(uploadedFileId)
    const downloadedChunks = []

    for await (const chunk of downloadStream) {
      downloadedChunks.push(Buffer.from(chunk))
    }

    const downloadedContent = Buffer.concat(downloadedChunks)

    expect(downloadedContent.equals(testContent)).toBe(true)

    await deleteDocumentFromGridFS(uploadedFileId)

    const deletedRecord = await mongoose.connection.db
      .collection('documents.files')
      .findOne({ _id: uploadedFileId })

    expect(deletedRecord).toBeNull()

    uploadedFileId = null
  })
})

test('aborts a failed upload and preserves the original error', async () => {
  const { GridFSBucket, ObjectId } = require('mongodb')
  const { Writable } = require('node:stream')

  const originalOpenUploadStream =
    GridFSBucket.prototype.openUploadStream

  const uploadError = new Error('Simulated GridFS upload failure')
  const abort = jest.fn().mockResolvedValue(undefined)

  const failingStream = new Writable({
    write(_chunk, _encoding, callback) {
      callback(uploadError)
    },
  })

  failingStream.id = new ObjectId()
  failingStream.abort = abort

  GridFSBucket.prototype.openUploadStream = jest.fn(
    () => failingStream
  )

  try {
    await expect(
      uploadDocumentToGridFS(
        Buffer.from('failure test'),
        'failed-upload.txt',
        testMetadata
      )
    ).rejects.toBe(uploadError)

    expect(abort).toHaveBeenCalledTimes(1)
  } finally {
    GridFSBucket.prototype.openUploadStream =
      originalOpenUploadStream
  }
})
