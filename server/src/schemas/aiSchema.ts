
import { z } from 'zod'

export const summarizeTaskSchema = z.object({
  taskId: z
    .string()
    .regex(/^[a-fA-F0-9]{24}$/, 'A valid task ID is required'),
}).strict()

export type SummarizeTaskInput = z.infer<
  typeof summarizeTaskSchema
>
