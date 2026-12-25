import crypto from 'node:crypto'

const ALGO = 'aes-256-gcm'
const IV_LEN = 12
const TAG_LEN = 16

export interface EncryptionKeys {
  v1: string
  v2?: string
}

function getKeys(env: NodeJS.ProcessEnv = process.env): EncryptionKeys {
  const k1 = env['ENC_KEY_V1']
  if (!k1) throw new Error('ENC_KEY_V1 missing')
  const k2 = env['ENC_KEY_V2']
  return k2 ? { v1: k1, v2: k2 } : { v1: k1 }
}

function keyBytes(key: string): Buffer {
  return crypto.createHash('sha256').update(key).digest()
}

/** Newest key first: new payloads are written with the highest version. */
function writeKey(keys: EncryptionKeys): { version: string; key: string } {
  if (keys.v2) return { version: 'v2', key: keys.v2 }
  return { version: 'v1', key: keys.v1 }
}

function readKey(keys: EncryptionKeys, version: string): string {
  if (version === 'v1') return keys.v1
  if (version === 'v2') {
    if (!keys.v2) throw new Error('Payload encrypted with ENC_KEY_V2 but that key is not configured')
    return keys.v2
  }
  throw new Error(`Unsupported encryption version: ${version}`)
}

export function encrypt(plaintext: string, env: NodeJS.ProcessEnv = process.env): string {
  const keys = getKeys(env)
  const { version, key } = writeKey(keys)
  const iv = crypto.randomBytes(IV_LEN)
  const cipher = crypto.createCipheriv(ALGO, keyBytes(key), iv)
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${version}:` + Buffer.concat([iv, tag, enc]).toString('base64')
}

export function decrypt(payload: string, env: NodeJS.ProcessEnv = process.env): string {
  const sep = payload.indexOf(':')
  if (sep <= 0) throw new Error('Unsupported encryption payload format')
  const version = payload.slice(0, sep)
  const raw = Buffer.from(payload.slice(sep + 1), 'base64')
  if (raw.length <= IV_LEN + TAG_LEN) throw new Error('Encrypted payload is truncated')
  const iv = raw.subarray(0, IV_LEN)
  const tag = raw.subarray(IV_LEN, IV_LEN + TAG_LEN)
  const data = raw.subarray(IV_LEN + TAG_LEN)
  const key = readKey(getKeys(env), version)
  const decipher = crypto.createDecipheriv(ALGO, keyBytes(key), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex')
}
