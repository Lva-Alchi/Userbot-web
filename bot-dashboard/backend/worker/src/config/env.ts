import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  ENC_KEY_V1: z.string().min(1),
  WORKER_HEARTBEAT_TTL_MS: z.coerce.number().int().default(15000),
  WORKER_LOCK_TTL_MS: z.coerce.number().int().default(30000),
  WORKER_LOCK_RENEW_MS: z.coerce.number().int().default(10000),
  WORKER_ID: z.string().default(`worker-${process.pid}`)
})

export type WorkerEnv = z.infer<typeof envSchema>

export function loadEnv(source: NodeJS.ProcessEnv = process.env): WorkerEnv {
  const parsed = envSchema.safeParse(source)
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  }
  return parsed.data
}
