
import { z } from 'zod'

export const sendMessageSchema = z
  .object({
    recipientId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, 'Invalid recipient ID'),

    content: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(2000, 'Message cannot exceed 2000 characters'),
  })
  .strict()

export const conversationUserSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid user ID')

export type SendMessageInput = z.infer<
  typeof sendMessageSchema
>
