
import { z } from 'zod'

const taskPriorities = ['Low', 'Medium', 'High'] as const

const taskStatuses = [
  'Todo',
  'In Progress',
  'Completed',
] as const

export const createTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Task title must contain at least 3 characters')
      .max(80, 'Task title cannot exceed 80 characters'),

    description: z
      .string()
      .trim()
      .max(300, 'Description cannot exceed 300 characters')
      .default(''),

    priority: z.enum(taskPriorities).default('Medium'),

    status: z.enum(taskStatuses).default('Todo'),

    dueDate: z
      .string()
      .datetime({ offset: true })
      .or(z.iso.date())
      .transform((value) => new Date(value)),

    assigneeName: z
      .string()
      .trim()
      .max(100, 'Assignee name cannot exceed 100 characters')
      .default(''),

    assignedTo: z
      .string()
      .regex(/^[a-f\d]{24}$/i, 'Invalid assigned user ID')
      .nullable()
      .optional(),
  })
  .strict()

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(3).max(80).optional(),

    description: z.string().trim().max(300).optional(),

    priority: z.enum(taskPriorities).optional(),

    status: z.enum(taskStatuses).optional(),

    dueDate: z
      .string()
      .datetime({ offset: true })
      .or(z.iso.date())
      .transform((value) => new Date(value))
      .optional(),

    assigneeName: z
      .string()
      .trim()
      .max(100)
      .optional(),

    assignedTo: z
      .string()
      .regex(/^[a-f\d]{24}$/i, 'Invalid assigned user ID')
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field must be provided'
  )

export const taskIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid task ID')

export type CreateTaskInput = z.infer<typeof createTaskSchema>

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>
