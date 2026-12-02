
import jwt from 'jsonwebtoken'
import type { CookieOptions, Response } from 'express'
import { env } from '../config/env.js'

const COOKIE_NAME = 'pulseworks_token'
const TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: TOKEN_LIFETIME_MS,
}

export interface JwtPayload {
  sub: string
}

export const generateToken = (userId: string): string => {
  return jwt.sign(
    { sub: userId },
    env.JWT_SECRET,
    { expiresIn: '1d' }
  )
}

export const verifyToken = (token: string): JwtPayload => {
  const decoded = jwt.verify(token, env.JWT_SECRET)

  if (
    typeof decoded === 'string' ||
    typeof decoded.sub !== 'string'
  ) {
    throw new Error('Invalid authentication token')
  }

  return { sub: decoded.sub }
}

export const setAuthCookie = (
  response: Response,
  token: string
): void => {
  response.cookie(COOKIE_NAME, token, cookieOptions)
}

export const clearAuthCookie = (
  response: Response
): void => {
  response.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
}

export const getAuthCookieName = (): string => COOKIE_NAME
