
import { z } from 'zod'

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must contain at least 2 characters')
      .max(80, 'Name cannot exceed 80 characters'),

    email: z
      .email('Enter a valid email address')
      .trim()
      .toLowerCase()
      .max(254, 'Email cannot exceed 254 characters'),

    password: z
      .string()
      .min(12, 'Password must contain at least 12 characters')
      .max(72, 'Password cannot exceed 72 characters')
      .regex(/[a-z]/, 'Password must contain a lowercase letter')
      .regex(/[A-Z]/, 'Password must contain an uppercase letter')
      .regex(/[0-9]/, 'Password must contain a number')
      .regex(/[^A-Za-z0-9]/, 'Password must contain a special character'),
  })
  .strict()

export const loginSchema = z
  .object({
    email: z
      .email('Enter a valid email address')
      .trim()
      .toLowerCase()
      .max(254, 'Email cannot exceed 254 characters'),

    password: z
      .string()
      .min(1, 'Password is required')
      .max(72, 'Invalid credentials'),
  })
  .strict()

export type RegisterInput = z.infer<typeof registerSchema>

export type LoginInput = z.infer<typeof loginSchema>
