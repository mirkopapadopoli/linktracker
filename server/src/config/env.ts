import { z } from 'zod'

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DASHBOARD_SECRET: z.string().min(32),
  ALLOWED_ORIGIN: z.string().default('http://localhost:5173'),
  AIRPROXY_HOST: z.string().min(1),
  AIRPROXY_PORT: z.coerce.number().min(1).max(65535),
  AIRPROXY_USERNAME: z.string().min(1),
  AIRPROXY_PASSWORD: z.string().min(1),
  AIRPROXY_ROTATE_URL: z.string().url().optional(),
  ACTIVE_HOURS_START: z.coerce.number().min(0).max(23).default(0),
  ACTIVE_HOURS_END: z.coerce.number().min(1).max(24).default(24),
  MAX_CONCURRENT_BROWSERS: z.coerce.number().min(1).max(10).default(3),
}).superRefine((data, ctx) => {
  if (data.ACTIVE_HOURS_END <= data.ACTIVE_HOURS_START) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ACTIVE_HOURS_END'],
      message: `ACTIVE_HOURS_END (${data.ACTIVE_HOURS_END}) must be greater than ACTIVE_HOURS_START (${data.ACTIVE_HOURS_START})`,
    })
  }
})

export type Env = z.infer<typeof envSchema>

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
