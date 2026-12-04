
import { randomBytes, createHash } from 'node:crypto'
import { Types } from 'mongoose'

import { Session } from '../models/Session.js'

const SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000

function hashToken(token: string): string {
  return createHash('sha256')
    .update(token)
    .digest('hex')
}

export interface CreatedSession {
  token: string
  sessionId: string
  expiresAt: Date
}

export async function createSession(
  userId: string
): Promise<CreatedSession> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user ID')
  }

  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(
    Date.now() + SESSION_LIFETIME_MS
  )

  const session = await Session.create({
    userId: new Types.ObjectId(userId),
    tokenHash: hashToken(token),
    expiresAt,
    revokedAt: null,
  })

  return {
    token,
    sessionId: session._id.toString(),
    expiresAt,
  }
}

export async function validateSession(
  token: string
) {
  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    return null
  }

  const session = await Session.findOne({
    tokenHash: hashToken(token),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).select('_id userId expiresAt')

  return session
}

export async function revokeSession(
  token: string
): Promise<boolean> {
  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    return false
  }

  const result = await Session.updateOne(
    {
      tokenHash: hashToken(token),
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  )

  return result.modifiedCount === 1
}
