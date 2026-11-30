
import dotenv from 'dotenv'
import { z } from 'zod'

dotenv.config()

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),

  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),

  MONGODB_URI: z
    .string()
    .min(1, 'MongoDB connection URI is required'),

  CLIENT_URL: z
    .string()
    .url('CLIENT_URL must be a valid URL'),
})

const parsedEnv = envSchema.safeParse(process.env)

if (!parsedEnv.success) {
  console.error(
    'Invalid environment configuration:',
    parsedEnv.error.flatten().fieldErrors
  )

  process.exit(1)
}

export const env = parsedEnv.data
