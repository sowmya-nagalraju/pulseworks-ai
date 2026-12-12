
import { z } from 'zod'

export const summarizeTaskSchema = z.object({
  taskId: z
    .string()
    .regex(/^[a-fA-F0-9]{24}$/, 'A valid task ID is required'),
}).strict()

export type SummarizeTaskInput = z.infer<
  typeof summarizeTaskSchema
>

export const askDocumentSchema = z.object({
  taskId: z
    .string()
    .regex(/^[a-fA-F0-9]{24}$/, 'A valid task ID is required'),

  question: z
    .string()
    .trim()
    .min(1, 'A question is required')
    .max(2000, 'Question must not exceed 2000 characters'),

  topK: z
    .number()
    .int()
    .min(1)
    .max(8)
    .optional(),
}).strict()

export type AskDocumentInput = z.infer<
  typeof askDocumentSchema
>
