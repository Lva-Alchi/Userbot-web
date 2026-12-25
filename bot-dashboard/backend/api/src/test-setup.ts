import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const envPath = resolve(__dirname, '..', '.env')

if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath)
}

process.env['NODE_ENV'] = 'test'
