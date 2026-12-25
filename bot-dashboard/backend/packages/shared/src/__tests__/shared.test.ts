import { describe, it, expect } from 'vitest'
import { validateFeatureConfig, getFeatures, featureAllowedOnChannel } from '../registry'
import { encrypt, decrypt } from '../crypto'

describe('registry', () => {
  it('validates a known feature', () => {
    const r = validateFeatureConfig('autoReply', { enabled: true, keywords: ['hi'], response: 'hello' })
    expect(r.success).toBe(true)
  })

  it('rejects unknown feature', () => {
    const r = validateFeatureConfig('nope', {})
    expect(r.success).toBe(false)
  })

  it('applies defaults', () => {
    const r = validateFeatureConfig('autoReply', {})
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.enabled).toBe(false)
  })

  it('filters by channel', () => {
    expect(getFeatures('TELEGRAM').map((f) => f.key)).toContain('commands')
    expect(featureAllowedOnChannel('commands', 'WHATSAPP')).toBe(false)
  })
})

describe('crypto', () => {
  const env = { ENC_KEY_V1: 'test-key-0123456789abcdef' } as NodeJS.ProcessEnv

  it('round-trips', () => {
    const enc = encrypt('secret', env)
    expect(enc.startsWith('v1:')).toBe(true)
    expect(decrypt(enc, env)).toBe('secret')
  })

  it('fails on wrong key', () => {
    const enc = encrypt('secret', env)
    expect(() => decrypt(enc, { ENC_KEY_V1: 'different-key-abcdef0123456789' } as NodeJS.ProcessEnv)).toThrow()
  })
})
