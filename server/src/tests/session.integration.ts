
import 'dotenv/config'

import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { io as createSocket } from 'socket.io-client'

const TEST_DATABASE_NAME = 'pulseworks_integration_test'

const testUri = process.env.MONGODB_TEST_URI

if (!testUri) {
  throw new Error('MONGODB_TEST_URI is required')
}

const databaseUrl = new URL(testUri)

if (
  databaseUrl.protocol !== 'mongodb:' ||
  databaseUrl.hostname !== '127.0.0.1' ||
  databaseUrl.port !== '27017' ||
  databaseUrl.pathname !== `/${TEST_DATABASE_NAME}`
) {
  throw new Error(
    `Safety check failed. Only the local ${TEST_DATABASE_NAME} database is allowed.`
  )
}

// Override the normal URI before importing application modules.
process.env.MONGODB_URI = testUri

interface ApiResult {
  response: Response
  body: any
}

interface AuthData {
  token: string
  user: {
    id: string
    name: string
    email: string
  }
}

interface ChatAcknowledgement {
  success: boolean
  message?: string
  data?: {
    id: string
    content: string
  }
}

function pass(message: string): void {
  console.log(`PASS: ${message}`)
}

function hashToken(token: string): string {
  return createHash('sha256')
    .update(token)
    .digest('hex')
}

async function wait(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function waitForSocket(
  socket: ReturnType<typeof createSocket>
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Socket connection timed out'))
    }, 7000)

    socket.once('connect', () => {
      clearTimeout(timeout)
      resolve()
    })

    socket.once('connect_error', (error) => {
      clearTimeout(timeout)
      reject(error)
    })

    socket.connect()
  })
}

async function expectSocketRejected(
  socket: ReturnType<typeof createSocket>
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Expected socket authentication rejection'))
    }, 7000)

    socket.once('connect', () => {
      clearTimeout(timeout)
      reject(new Error('Socket unexpectedly connected'))
    })

    socket.once('connect_error', () => {
      clearTimeout(timeout)
      resolve()
    })

    socket.connect()
  })
}

function waitForMessage(
  socket: ReturnType<typeof createSocket>,
  expectedContent: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Expected chat message was not received'))
    }, 7000)

    socket.on('chat:message', (message: { content: string }) => {
      if (message.content === expectedContent) {
        clearTimeout(timeout)
        socket.off('chat:message')
        resolve()
      }
    })
  })
}

async function sendChat(
  socket: ReturnType<typeof createSocket>,
  recipientId: string,
  content: string
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    socket.emit(
      'chat:send',
      { recipientId, content },
      (acknowledgement: ChatAcknowledgement) => {
        if (!acknowledgement?.success) {
          reject(
            new Error(
              acknowledgement?.message ?? 'Chat send failed'
            )
          )
          return
        }

        resolve()
      }
    )
  })
}

async function main(): Promise<void> {
  const mongooseModule = await import('mongoose')
const mongoose = mongooseModule.default
 const appModule = await import('../app.js')


const app = appModule.default as unknown as import('express').Express


assert.equal(
  typeof app,
  'function',
  'The integration test did not import a valid Express application'
)
  const { connectDatabase } = await import('../config/database.js')
  const { initializeSocketServer } = await import('../sockets/socketServer.js')
  const { Session } = await import('../models/Session.js')
  const { Message } = await import('../models/Message.js')

  const httpServer = createServer(app)

  let socketServer:
    | ReturnType<typeof initializeSocketServer>
    | undefined

  let serverListening = false

  const sockets: ReturnType<typeof createSocket>[] = []

  try {
    await connectDatabase(testUri)

    assert.equal(
      mongoose.connection.name,
      TEST_DATABASE_NAME,
      'Connected to an unexpected database'
    )

    pass('Connected only to the isolated test database')

    // Clear only the dedicated integration-test database.
    await mongoose.connection.dropDatabase()

    console.log('[TEST] Starting temporary HTTP server...')

socketServer = initializeSocketServer(httpServer)

await new Promise<void>((resolve, reject) => {
  httpServer.once('error', (error) => {
    console.error('[TEST] HTTP server error:', error)
    reject(error)
  })

  httpServer.listen(0, '127.0.0.1', () => {
    serverListening = true
    console.log('[TEST] HTTP server listening')
    resolve()
  })
})

console.log('[TEST] Preparing API requests...')

    const address = httpServer.address()

    assert.ok(address && typeof address !== 'string')

    const baseUrl = `http://127.0.0.1:${address.port}`

    async function api(
      path: string,
      options: RequestInit = {}
    ): Promise<ApiResult> {
      const response = await fetch(`${baseUrl}/api${path}`, options)

      const body = await response.json()

      return { response, body }
    }

    async function register(
      name: string,
      email: string
    ): Promise<AuthData> {
      const result = await api('/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          email,
          password: 'PulseTest!2026Secure',
        }),
      })

      assert.equal(result.response.status, 201)
      assert.equal(result.body.success, true)

      return result.body.data
    }

    async function login(
      email: string
    ): Promise<AuthData> {
      const result = await api('/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password: 'PulseTest!2026Secure',
        }),
      })

      assert.equal(result.response.status, 200)
      assert.equal(result.body.success, true)

      return result.body.data
    }

    async function checkSession(
      token: string,
      expectedStatus: number
    ): Promise<void> {
      const result = await api('/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      assert.equal(result.response.status, expectedStatus)
    }

    const unique = randomUUID().replaceAll('-', '')
    const emailA = `session-a-${unique}@example.com`
    const emailB = `session-b-${unique}@example.com`
    console.log('[TEST] Registering first temporary user...')
    // Create two temporary users.
    const userAFirstSession = await register(
      'Integration User A',
      emailA
    )

    const userASecondSession = await login(emailA)

    const userB = await register(
      'Integration User B',
      emailB
    )

    assert.notEqual(
      userAFirstSession.token,
      userASecondSession.token
    )

    pass('Two users registered and separate sessions created')


    // Verify workspace and task-level document isolation.
    const workspaceResult = await api('/workspaces', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userASecondSession.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: `Isolation Workspace ${unique.slice(0, 12)}`,
      }),
    })

    assert.equal(workspaceResult.response.status, 201)
    assert.equal(workspaceResult.body.success, true)

    const workspaceId =
      workspaceResult.body.data.workspace._id as string

    const taskResult = await api('/tasks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userASecondSession.token}`,
        'X-Workspace-Id': workspaceId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: `Private Document Task ${unique.slice(0, 12)}`,
        description: 'Integration test task',
        priority: 'High',
        status: 'Todo',
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      }),
    })

    assert.equal(taskResult.response.status, 201)
    assert.equal(taskResult.body.success, true)

    const privateTaskId =
      taskResult.body.data._id as string

    assert.match(privateTaskId, /^[a-f0-9]{24}$/i)

    pass('Created User A workspace and private task through HTTP')

    // User B must not access the workspace without membership.
    const { WorkspaceMembership } =
      await import('../models/WorkspaceMembership.js')

    const headersForUserB = {
      Authorization: `Bearer ${userB.token}`,
      'X-Workspace-Id': workspaceId,
    }

    const noMembershipDocuments = await api(
      `/tasks/${privateTaskId}/documents`,
      { headers: headersForUserB }
    )

    assert.equal(noMembershipDocuments.response.status, 404)

    const noMembershipQuestion = await api(
      '/ai/ask-document',
      {
        method: 'POST',
        headers: {
          ...headersForUserB,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId: privateTaskId,
          question: 'What does the private document contain?',
        }),
      }
    )

    assert.equal(noMembershipQuestion.response.status, 404)

    pass('User B cannot access document endpoints without workspace membership')

    // Add User B as an ordinary workspace member.
    await WorkspaceMembership.create({
      workspaceId,
      userId: userB.user.id,
      role: 'member',
      status: 'active',
    })

    // Membership alone must not grant access to User A's private task.
    const memberDocuments = await api(
      `/tasks/${privateTaskId}/documents`,
      { headers: headersForUserB }
    )

    assert.equal(memberDocuments.response.status, 404)

    const memberQuestion = await api(
      '/ai/ask-document',
      {
        method: 'POST',
        headers: {
          ...headersForUserB,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId: privateTaskId,
          question: 'What does the private document contain?',
        }),
      }
    )

    assert.equal(memberQuestion.response.status, 404)

    pass('Workspace membership does not grant access to another user’s private task')


    // End-to-end document upload, indexing, retrieval and answer test.
    const integrationDocumentName = `rag-integration-${unique}.txt`

    const integrationDocumentText = [
      'PulseWorks RAG integration reference.',
      'The Aurora research station stores exactly 48000 liters of clean water in its primary reservoir.',
      'The emergency clinic receives first priority during water allocation.',
      'The research station is located in the northern district.',
      'This document is used to verify real document extraction, local embeddings, MongoDB storage and semantic retrieval.',
    ].join('\n\n')

    const uploadForm = new FormData()
    uploadForm.append(
      'file',
      new Blob(
        [new TextEncoder().encode(integrationDocumentText)],
        { type: 'text/plain' }
      ),
      integrationDocumentName
    )

    const uploadResult = await api(
      `/tasks/${privateTaskId}/documents`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userASecondSession.token}`,
          'X-Workspace-Id': workspaceId,
        },
        body: uploadForm,
      }
    )

    assert.equal(
      uploadResult.response.status,
      201,
      `Document upload failed: ${JSON.stringify(uploadResult.body)}`
    )
    assert.equal(uploadResult.body.success, true)

    const uploadedDocument =
      uploadResult.body.data.document

    assert.equal(uploadedDocument.originalName, integrationDocumentName)
    assert.equal(uploadedDocument.status, 'ready')
    assert.ok(uploadedDocument.chunkCount > 0)

    pass('Uploaded TXT document through the real HTTP endpoint')

    // Verify the document is listed as ready for the correct task.
    const { Document } = await import('../models/Document.js')
    const { DocumentChunk } = await import('../models/DocumentChunk.js')

    const documentRecord = await Document.findById(
      uploadedDocument.id
    ).lean()

    assert.ok(documentRecord)
    assert.equal(documentRecord.status, 'ready')
    assert.equal(documentRecord.taskId.toString(), privateTaskId)
    assert.equal(documentRecord.workspaceId.toString(), workspaceId)

    const storedChunks = await DocumentChunk.find({
      documentId: documentRecord._id,
      taskId: privateTaskId,
      workspaceId,
    }).lean()

    assert.equal(storedChunks.length, uploadedDocument.chunkCount)
    assert.ok(storedChunks.length > 0)

    for (const chunk of storedChunks) {
      assert.equal(chunk.embedding.length, 384)
      assert.ok(chunk.embedding.every(Number.isFinite))
      assert.ok(chunk.text.includes('Aurora'))
    }

    pass('Verified real MongoDB chunks and valid 384-dimensional embeddings')

    const listedDocuments = await api(
      `/tasks/${privateTaskId}/documents`,
      {
        headers: {
          Authorization: `Bearer ${userASecondSession.token}`,
          'X-Workspace-Id': workspaceId,
        },
      }
    )

    assert.equal(listedDocuments.response.status, 200)

const listedDocument = listedDocuments.body.data.documents.find(
  (item: { id?: string }) => item.id === uploadedDocument.id
)

    assert.ok(listedDocument)
    assert.equal(listedDocument.status, 'ready')
    assert.equal(listedDocument.chunkCount, storedChunks.length)

    pass('Verified task document listing and indexing status')

    // Mock only the final OpenRouter chat request.
    // Upload, extraction, embeddings, storage and retrieval remain real.
    const originalFetch = globalThis.fetch
    let mockedChatRequestCount = 0
    let capturedExcerpts: Array<{
      filename: string
      text: string
      chunkIndex: number
    }> = []

    globalThis.fetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const requestedUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url

      if (
        requestedUrl ===
        'https://openrouter.ai/api/v1/chat/completions'
      ) {
        mockedChatRequestCount += 1

        const requestBody = JSON.parse(
          String(init?.body ?? '{}')
        )

        const userMessage = requestBody.messages?.find(
          (message: { role: string }) => message.role === 'user'
        )

        assert.ok(userMessage?.content)

        const parsedMessage = JSON.parse(userMessage.content)

        assert.equal(
          parsedMessage.question,
          'How much clean water does the Aurora research station store in its primary reservoir?'
        )

        capturedExcerpts = parsedMessage.documentExcerpts

        assert.ok(capturedExcerpts.length > 0)
        assert.ok(
          capturedExcerpts.some(
            (excerpt) =>
              excerpt.filename === integrationDocumentName &&
              excerpt.text.includes('48000 liters')
          ),
          'Retrieved excerpts did not contain the uploaded document evidence'
        )

        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    'The Aurora research station stores exactly 48,000 liters of clean water in its primary reservoir. [Source 1]',
                },
              },
            ],
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          }
        )
      }

      return originalFetch(input, init)
    }

    try {
      const questionResult = await api('/ai/ask-document', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userASecondSession.token}`,
          'X-Workspace-Id': workspaceId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId: privateTaskId,
          question:
            'How much clean water does the Aurora research station store in its primary reservoir?',
        }),
      })

      assert.equal(
        questionResult.response.status,
        200,
        `Document question failed: ${JSON.stringify(questionResult.body)}`
      )

      assert.equal(questionResult.body.success, true)
      assert.match(
        questionResult.body.data.answer,
        /48,000 liters/
      )

      assert.equal(mockedChatRequestCount, 1)
      assert.ok(questionResult.body.data.sources.length > 0)

      assert.ok(
        questionResult.body.data.sources.some(
          (source: {
            fileName: string
            excerpt: string
          }) =>
            source.fileName === integrationDocumentName &&
            source.excerpt.includes('48000 liters')
        )
      )

      pass('Real query embedding and scoped MongoDB retrieval returned the correct document evidence')
      pass('Document Q&A returned a grounded answer with verified source excerpts')
      pass('Only the final answer-generation request was mocked')
    } finally {
      globalThis.fetch = originalFetch
    }


    // Both sessions for User A must remain valid.
    await checkSession(userAFirstSession.token, 200)
    await checkSession(userASecondSession.token, 200)
    await checkSession(userB.token, 200)

    pass('Multiple independent sessions are valid simultaneously')

    // Connect all three sockets.
    const socketA = createSocket(baseUrl, {
      auth: { token: userAFirstSession.token },
      reconnection: false,
      timeout: 5000,
    })

    const socketB = createSocket(baseUrl, {
      auth: { token: userASecondSession.token },
      reconnection: false,
      timeout: 5000,
    })

    const socketUserB = createSocket(baseUrl, {
      auth: { token: userB.token },
      reconnection: false,
      timeout: 5000,
    })

    sockets.push(socketA, socketB, socketUserB)

    await Promise.all([
      waitForSocket(socketA),
      waitForSocket(socketB),
      waitForSocket(socketUserB),
    ])

    await wait(150)

    pass('All three authenticated Socket.IO connections established')

    // Log out only User A's first session.
    const disconnected = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Logged-out socket did not disconnect'))
      }, 5000)

      socketA.once('disconnect', () => {
        clearTimeout(timeout)
        resolve()
      })
    })

    const logoutResult = await api('/auth/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userAFirstSession.token}`,
      },
    })

    assert.equal(logoutResult.response.status, 200)

    await disconnected

    await checkSession(userAFirstSession.token, 401)
    await checkSession(userASecondSession.token, 200)

    assert.equal(socketA.connected, false)
    assert.equal(socketB.connected, true)
    assert.equal(socketUserB.connected, true)

    pass('Logging out one session leaves the other session connected')

    // User B sends a message to User A's remaining session.
    const firstMessage = `B-to-A-${unique}`
    const firstDelivery = waitForMessage(socketB, firstMessage)

    await sendChat(
      socketUserB,
      userASecondSession.user.id,
      firstMessage
    )

    await firstDelivery

    pass('Chat message delivered from User B to User A')

    // User A replies to User B.
    const secondMessage = `A-to-B-${unique}`
    const secondDelivery = waitForMessage(socketUserB, secondMessage)

    await sendChat(
      socketB,
      userB.user.id,
      secondMessage
    )

    await secondDelivery

    pass('Chat reply delivered from User A to User B')

    // Verify that both messages were persisted.
    const savedMessageCount = await Message.countDocuments({
      content: {
        $in: [firstMessage, secondMessage],
      },
    })

    assert.equal(savedMessageCount, 2)

    pass('Both chat messages persisted in MongoDB')

    // Expire User B's session and verify HTTP and socket rejection.
    await Session.updateOne(
      {
        tokenHash: hashToken(userB.token),
      },
      {
        $set: {
          expiresAt: new Date(Date.now() - 1000),
        },
      }
    )

    await checkSession(userB.token, 401)

    const expiredSocket = createSocket(baseUrl, {
      auth: { token: userB.token },
      reconnection: false,
      timeout: 5000,
    })

    sockets.push(expiredSocket)

    await expectSocketRejected(expiredSocket)

    pass('Expired sessions are rejected by HTTP and Socket.IO')

    console.log('\nALL INTEGRATION CHECKS PASSED')
  } finally {
    for (const socket of sockets) {
      socket.disconnect()
    }

    if (socketServer) {
      await new Promise<void>((resolve) => {
        socketServer!.close(() => resolve())
      })
    } else if (serverListening) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve())
      })
    }

    if (mongoose.connection.readyState === 1) {
      if (mongoose.connection.name === TEST_DATABASE_NAME) {
        await mongoose.connection.dropDatabase()
        console.log('Test database cleaned up')
      } else {
        console.error(
          'Safety warning: unexpected database; cleanup skipped'
        )
      }

      await mongoose.disconnect()
    }
  }
}

main().catch((error: unknown) => {
  console.error('\nINTEGRATION TEST FAILED')
  console.error(error)
  process.exitCode = 1
})
