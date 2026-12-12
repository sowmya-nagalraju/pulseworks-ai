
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

  CLOUDINARY_CLOUD_NAME: z
    .string()
    .min(1, 'Cloudinary cloud name is required'),

  CLOUDINARY_API_KEY: z
    .string()
    .min(1, 'Cloudinary API key is required'),

  CLOUDINARY_API_SECRET: z
    .string()
    .min(1, 'Cloudinary API secret is required'),

  OPENROUTER_API_KEY: z
    .string()
    .min(1, 'OpenRouter API key is required'),

  OPENROUTER_MODEL: z
    .string()
    .min(1, 'OpenRouter model is required')
    .default('openrouter/free'),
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
