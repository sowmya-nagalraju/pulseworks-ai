
// PulseWorks AI - Authentication and CRUD integration tests

// Load environment variables before importing the application.
process.env.NODE_ENV = 'test'
require('dotenv').config({ quiet: true })

const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const request = require('supertest')

const { Workspace } = require('../dist/models/Workspace.js')
const {
  WorkspaceMembership,
} = require('../dist/models/WorkspaceMembership.js')

const {
  getActiveWorkspaceMembership,
} = require('../dist/services/workspaceService.js')

// Never fall back to the development database.
const testUri = process.env.MONGODB_TEST_URI

if (!testUri) {
  throw new Error(
    'MONGODB_TEST_URI is required. Tests will not use MONGODB_URI.'
  )
}

// Strictly restrict destructive test operations to the local test database.
let parsedTestUri

try {
  parsedTestUri = new URL(testUri)
} catch {
  throw new Error('MONGODB_TEST_URI is not a valid MongoDB URI.')
}

const testDatabaseName = decodeURIComponent(
  parsedTestUri.pathname.replace(/^\/+/, '')
)

if (
  parsedTestUri.protocol !== 'mongodb:' ||
  parsedTestUri.hostname !== '127.0.0.1' ||
  parsedTestUri.port !== '27017' ||
  testDatabaseName !== 'pulseworks_integration_test'
) {
  throw new Error(
    'Unsafe test database configuration. Expected local pulseworks_integration_test.'
  )
}

// Mock the ESM-only file-type package.
// File uploads are not covered by this Auth/CRUD test suite.
jest.mock('file-type', () => ({
  fileTypeFromBuffer: jest.fn(),
}))

// Import the compiled application only after environment setup.
const appModule = require('../dist/app.js')
const app = appModule.default ?? appModule

const { User } = require('../dist/models/User.js')
const { Task } = require('../dist/models/Task.js')
const { Session } = require('../dist/models/Session.js')
const { Activity } = require('../dist/models/Activity.js')

const MEMBER_EMAIL = 'jest.member@pulseworks.test'
const ADMIN_EMAIL = 'jest.admin@pulseworks.test'
const TEST_PASSWORD = 'PulseWorks#2026'

let member
let admin
let memberToken
let adminToken
let taskWorkspaceId

const dueDate = '2027-01-15'

async function login(email, password = TEST_PASSWORD) {
  return request(app)
    .post('/api/auth/login')
    .send({ email, password })
}

async function createTask(token, overrides = {}) {
  return request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${token}`)
    .set('X-Workspace-Id', taskWorkspaceId)
    .send({
      title: 'Jest integration task',
      description: 'Created by the automated test suite',
      priority: 'Medium',
      status: 'Todo',
      dueDate,
      ...overrides,
    })
}

// Set up a completely isolated test database and test users.
beforeAll(async () => {
  console.log('[SETUP 1] Connecting to MongoDB...')

  try {
    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      runtimeAdapters: {
        os: require('node:os'),
      },
    })

    console.log('[SETUP 2] MongoDB connected.')
    console.log('[SETUP INFO] Host:', mongoose.connection.host)
    console.log('[SETUP INFO] Database:', mongoose.connection.name)
  } catch (error) {
    console.error('[SETUP ERROR] MongoDB connection failed:')
    console.error(error)
    throw error
  }

  // Verify the actual connected database before destructive operations.
  if (
    mongoose.connection.name !== 'pulseworks_integration_test' ||
    mongoose.connection.host !== '127.0.0.1'
  ) {
    throw new Error(
      'Connected MongoDB database does not match the approved test database.'
    )
  }

  console.log('[SETUP 3] Clearing the test database...')

  await mongoose.connection.dropDatabase()

  console.log('[SETUP 4] Test database cleared.')
  console.log('[SETUP 5] Initializing model indexes...')

  await Promise.all([
    User.init(),
    Task.init(),
    Session.init(),
    Activity.init(),
    Workspace.init(),
    WorkspaceMembership.init(),
  ])

  console.log('[SETUP 6] Model indexes initialized.')

  // Create test users.
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12)

  member = await User.create({
    name: 'Jest Member',
    email: MEMBER_EMAIL,
    passwordHash,
    role: 'member',
    isActive: true,
  })

  admin = await User.create({
    name: 'Jest Administrator',
    email: ADMIN_EMAIL,
    passwordHash,
    role: 'admin',
    isActive: true,
  })

  console.log('[SETUP 7] Test users created.')

  // Authenticate both test users and obtain their tokens.
  const memberLogin = await login(MEMBER_EMAIL)
  console.log('[SETUP 8] Member login completed.')

  const adminLogin = await login(ADMIN_EMAIL)
  console.log('[SETUP 9] Administrator login completed.')

  if (memberLogin.status !== 200 || adminLogin.status !== 200) {
    throw new Error(
      `Unable to create authenticated test sessions. Member: ${memberLogin.status}, Admin: ${adminLogin.status}`
    )
  }

  memberToken = memberLogin.body.data.token
  adminToken = adminLogin.body.data.token

  if (!memberToken || !adminToken) {
    throw new Error('Authentication tokens were not returned by the API.')
  }

  console.log('[SETUP 10] Authentication setup completed.')

  // Create a shared workspace for task authorization tests.
  const taskWorkspace = await Workspace.create({
    name: 'Task CRUD Test Workspace',
    createdBy: member._id,
    status: 'active',
  })

  taskWorkspaceId = taskWorkspace._id.toString()

  await WorkspaceMembership.create([
    {
      workspaceId: taskWorkspace._id,
      userId: member._id,
      role: 'member',
      status: 'active',
    },
    {
      workspaceId: taskWorkspace._id,
      userId: admin._id,
      role: 'admin',
      status: 'active',
    },
  ])

  console.log('[SETUP 11] Task workspace and memberships created.')
}, 30000)

// Clean up only the approved local test database.
afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    if (
      mongoose.connection.name === 'pulseworks_integration_test' &&
      mongoose.connection.host === '127.0.0.1'
    ) {
      await mongoose.connection.dropDatabase()
      console.log('[CLEANUP] Test database cleared.')
    }

    await mongoose.disconnect()
    console.log('[CLEANUP] MongoDB disconnected.')
  }
}, 30000)

describe('Authentication API', () => {
  test('registers a new member successfully', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'New Jest Member',
        email: 'new.member@pulseworks.test',
        password: TEST_PASSWORD,
      })

    expect(response.status).toBe(201)
    expect(response.body.success).toBe(true)
    expect(response.body.data.user.email).toBe(
      'new.member@pulseworks.test'
    )
    expect(response.body.data.user.role).toBe('member')
    expect(response.body.data.token).toMatch(/^[a-f0-9]{64}$/i)
  })

  test('rejects duplicate registration', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Duplicate Member',
        email: MEMBER_EMAIL,
        password: TEST_PASSWORD,
      })

    expect(response.status).toBe(409)
    expect(response.body.success).toBe(false)
  })

  test('rejects invalid registration data', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'A',
        email: 'invalid-email',
        password: 'weak',
      })

    expect(response.status).toBe(400)
    expect(response.body.success).toBe(false)
    expect(response.body.message).toBe('Request validation failed')
    expect(response.body.errors.length).toBeGreaterThan(0)
  })

  test('logs in with valid credentials', async () => {
    const response = await login(MEMBER_EMAIL)

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)
    expect(response.body.data.user.email).toBe(MEMBER_EMAIL)
    expect(response.body.data.token).toMatch(/^[a-f0-9]{64}$/i)
  })

  test('rejects an incorrect password', async () => {
    const response = await login(
      MEMBER_EMAIL,
      'IncorrectPassword#2026'
    )

    expect(response.status).toBe(401)
    expect(response.body.success).toBe(false)
  })

  test('rejects requests without authentication', async () => {
    const response = await request(app)
      .get('/api/auth/me')

    expect(response.status).toBe(401)
    expect(response.body.success).toBe(false)
  })

  test('rejects malformed authentication tokens', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid-token')

    expect(response.status).toBe(401)
  })

  test('returns the authenticated user profile', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${memberToken}`)

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)
    expect(response.body.data.user.email).toBe(MEMBER_EMAIL)
    expect(response.body.data.user.role).toBe('member')
  })

  test('revokes a session on logout', async () => {
    // Use a separate session so other tests are not affected.
    const loginResponse = await login(MEMBER_EMAIL)
    const token = loginResponse.body.data.token

    const logoutResponse = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)

    expect(logoutResponse.status).toBe(200)
    expect(logoutResponse.body.success).toBe(true)

    const profileResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)

    expect(profileResponse.status).toBe(401)
  })
})

describe('Task CRUD API', () => {
  let memberTaskId
  let adminTaskId
  let privateAdminTaskId

  test('creates a task as a member', async () => {
    const response = await createTask(memberToken)

    expect(response.status).toBe(201)
    expect(response.body.success).toBe(true)
    expect(response.body.data.title).toBe('Jest integration task')
    expect(response.body.data.createdBy.toString()).toBe(
      member._id.toString()
    )

    memberTaskId = response.body.data._id
  })

  test('rejects invalid task data', async () => {
    const response = await createTask(memberToken, {
      title: 'A',
      dueDate: 'not-a-date',
    })

    expect(response.status).toBe(400)
    expect(response.body.success).toBe(false)
    expect(response.body.message).toBe('Request validation failed')
  })

  test('lists tasks accessible to the member', async () => {
    const response = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)
    expect(response.body.count).toBeGreaterThanOrEqual(1)

    expect(
      response.body.data.some(
        (task) => task._id === memberTaskId
      )
    ).toBe(true)
  })

  test('retrieves a task by ID', async () => {
    const response = await request(app)
      .get(`/api/tasks/${memberTaskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)

    expect(response.status).toBe(200)
    expect(response.body.data._id).toBe(memberTaskId)
  })

  test('updates a task successfully', async () => {
    const response = await request(app)
      .patch(`/api/tasks/${memberTaskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)
      .send({
        title: 'Updated Jest task',
        status: 'In Progress',
      })

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)
    expect(response.body.data.title).toBe('Updated Jest task')
    expect(response.body.data.status).toBe('In Progress')
  })

  test('rejects task assignment by a member', async () => {
    const response = await createTask(memberToken, {
      assignedTo: admin._id.toString(),
    })

    expect(response.status).toBe(403)
    expect(response.body.success).toBe(false)
  })

  test('allows an administrator to assign a task', async () => {
    const response = await createTask(adminToken, {
      title: 'Administrator assigned task',
      assignedTo: member._id.toString(),
    })

    expect(response.status).toBe(201)
    expect(response.body.data.assignedTo.toString()).toBe(
      member._id.toString()
    )

    adminTaskId = response.body.data._id
  })

  test('prevents a member from accessing another users task', async () => {
    // Create a separate admin-owned task that is NOT assigned to the member.
    const createResponse = await createTask(adminToken, {
      title: 'Private administrator task',
    })

    expect(createResponse.status).toBe(201)

    privateAdminTaskId = createResponse.body.data._id

    const response = await request(app)
      .get(`/api/tasks/${privateAdminTaskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)

    expect(response.status).toBe(404)
  })

  test('allows an administrator to retrieve any task', async () => {
    const response = await request(app)
      .get(`/api/tasks/${memberTaskId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)

    expect(response.status).toBe(200)
    expect(response.body.data._id).toBe(memberTaskId)
  })

  test('rejects invalid task IDs', async () => {
    const response = await request(app)
      .get('/api/tasks/invalid-id')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)

    expect(response.status).toBe(400)
  })

  test('deletes a task successfully', async () => {
    const response = await request(app)
      .delete(`/api/tasks/${memberTaskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', taskWorkspaceId)

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)

    const deletedTask = await Task.findById(memberTaskId)
    expect(deletedTask).toBeNull()
  })

  test('rejects unauthenticated task requests', async () => {
    const response = await request(app)
      .get('/api/tasks')

    expect(response.status).toBe(401)
  })
})

describe('Workspace API', () => {
  let memberWorkspaceId
  let adminWorkspaceId

  test('rejects unauthenticated workspace creation', async () => {
    const response = await request(app)
      .post('/api/workspaces')
      .send({ name: 'Unauthorized Workspace' })

    expect(response.status).toBe(401)
  })

  test('rejects invalid workspace names', async () => {
    const response = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'A' })

    expect(response.status).toBe(400)
    expect(response.body.success).toBe(false)
  })

  test('rejects unexpected workspace request properties', async () => {
    const response = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        name: 'Unexpected Property Workspace',
        createdBy: admin._id.toString(),
        role: 'owner',
      })

    expect(response.status).toBe(400)
  })

  test('creates a workspace and grants its creator owner membership', async () => {
    const response = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Member Private Workspace' })

    expect(response.status).toBe(201)
    expect(response.body.success).toBe(true)
    expect(response.body.data.workspace.name).toBe(
      'Member Private Workspace'
    )
    expect(response.body.data.membership.role).toBe('owner')
    expect(response.body.data.membership.status).toBe('active')

    memberWorkspaceId = response.body.data.workspace._id

    const membership = await WorkspaceMembership.findOne({
      workspaceId: memberWorkspaceId,
      userId: member._id,
    })

    expect(membership).not.toBeNull()
    expect(membership.role).toBe('owner')
    expect(membership.status).toBe('active')
  })

  test('creates a separate administrator workspace', async () => {
    const response = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Administrator Private Workspace' })

    expect(response.status).toBe(201)

    adminWorkspaceId = response.body.data.workspace._id
  })

  test('lists only workspaces belonging to the authenticated member', async () => {
    const response = await request(app)
      .get('/api/workspaces')
      .set('Authorization', `Bearer ${memberToken}`)

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)

    expect(
      response.body.data.some(
        (workspace) => workspace._id === memberWorkspaceId
      )
    ).toBe(true)

    expect(
      response.body.data.some(
        (workspace) => workspace._id === adminWorkspaceId
      )
    ).toBe(false)
  })

  test('allows an administrator to list their own workspace', async () => {
    const response = await request(app)
      .get('/api/workspaces')
      .set('Authorization', `Bearer ${adminToken}`)

    expect(response.status).toBe(200)

    expect(
      response.body.data.some(
        (workspace) => workspace._id === adminWorkspaceId
      )
    ).toBe(true)
  })

  test('rejects current workspace access without a workspace header', async () => {
    const response = await request(app)
      .get('/api/workspaces/current')
      .set('Authorization', `Bearer ${memberToken}`)

    expect(response.status).toBe(400)
    expect(response.body.message).toBe(
      'X-Workspace-Id header is required'
    )
  })

  test('rejects an invalid workspace header', async () => {
    const response = await request(app)
      .get('/api/workspaces/current')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', 'invalid-workspace-id')

    expect(response.status).toBe(400)
  })

  test('allows an active workspace member to access the current workspace', async () => {
    const response = await request(app)
      .get('/api/workspaces/current')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', memberWorkspaceId)

    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)
    expect(response.body.data.workspace._id).toBe(memberWorkspaceId)
    expect(response.body.data.membership.role).toBe('owner')
    expect(response.body.data.membership.status).toBe('active')
  })

  test('denies a global administrator who is not a workspace member', async () => {
    const response = await request(app)
      .get('/api/workspaces/current')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Workspace-Id', memberWorkspaceId)

    expect(response.status).toBe(404)
    expect(response.body.success).toBe(false)
  })

  test('verifies active membership for the workspace owner', async () => {
    const result = await getActiveWorkspaceMembership(
      member._id.toString(),
      memberWorkspaceId
    )

    expect(result).not.toBeNull()
    expect(result.membership.role).toBe('owner')
    expect(result.workspace._id.toString()).toBe(memberWorkspaceId)
  })

  test('denies a member access to another users workspace', async () => {
    const result = await getActiveWorkspaceMembership(
      member._id.toString(),
      adminWorkspaceId
    )

    expect(result).toBeNull()
  })

  test('denies access to an invalid workspace identifier', async () => {
    const result = await getActiveWorkspaceMembership(
      member._id.toString(),
      'invalid-workspace-id'
    )

    expect(result).toBeNull()
  })

  test('denies membership when the membership is suspended', async () => {
    await WorkspaceMembership.updateOne(
      {
        workspaceId: memberWorkspaceId,
        userId: member._id,
      },
      {
        $set: { status: 'suspended' },
      }
    )

    const accessResponse = await request(app)
      .get('/api/workspaces/current')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', memberWorkspaceId)

    expect(accessResponse.status).toBe(404)
    expect(accessResponse.body.success).toBe(false)

    const result = await getActiveWorkspaceMembership(
      member._id.toString(),
      memberWorkspaceId
    )

    expect(result).toBeNull()

    // Restore membership so the remaining test suite is unaffected.
    await WorkspaceMembership.updateOne(
      {
        workspaceId: memberWorkspaceId,
        userId: member._id,
      },
      {
        $set: { status: 'active' },
      }
    )
  })
})
