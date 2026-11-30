
import { z } from 'zod'

export const createUserSchema = z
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
  })
  .strict()

export const updateUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must contain at least 2 characters')
      .max(80, 'Name cannot exceed 80 characters')
      .optional(),

    email: z
      .email('Enter a valid email address')
      .trim()
      .toLowerCase()
      .max(254, 'Email cannot exceed 254 characters')
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field must be provided'
  )

export type CreateUserInput = z.infer<typeof createUserSchema>

export type UpdateUserInput = z.infer<typeof updateUserSchema>
