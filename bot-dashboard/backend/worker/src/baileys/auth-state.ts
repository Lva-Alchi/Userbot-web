import type { AuthenticationCreds, SignalDataSet } from '@whiskeysockets/baileys'

export interface StoredSession {
  creds: AuthenticationCreds
  keys: Record<string, SignalDataSet>
}

export interface SessionBackend {
  load: (botId: string) => Promise<StoredSession | null>
  save: (botId: string, state: StoredSession) => Promise<void>
}

export interface BaileysAuthState {
  creds: AuthenticationCreds
  keys: {
    get: (type: string, id: string) => Promise<SignalDataSet | undefined>
    set: (type: string, id: string, value: SignalDataSet) => Promise<void>
    list: (type: string) => Promise<string[]>
  }
  snapshot: () => Promise<StoredSession>
}

export function createAuthState(backend: SessionBackend, botId: string): BaileysAuthState {
  const store = new Map<string, SignalDataSet>()
  let creds: AuthenticationCreds | undefined

  const ready = (async () => {
    const stored = await backend.load(botId)
    if (!stored) return
    creds = stored.creds
    for (const [key, value] of Object.entries(stored.keys)) store.set(key, value)
  })()

  const snapshot = async (): Promise<StoredSession> => {
    await ready
    const keys: Record<string, SignalDataSet> = {}
    for (const [key, value] of store) keys[key] = value
    return { creds: creds as AuthenticationCreds, keys }
  }

  return {
    get creds() {
      return creds as AuthenticationCreds
    },
    set creds(value: AuthenticationCreds) {
      creds = value
    },
    keys: {
      async get(type: string, id: string) {
        await ready
        return store.get(`${type}:${id}`)
      },
      async set(type: string, id: string, value: SignalDataSet) {
        await ready
        store.set(`${type}:${id}`, value)
      },
      async list(type: string) {
        await ready
        return [...store.keys()].filter((k) => k.startsWith(`${type}:`)).map((k) => k.slice(type.length + 1))
      },
    },
    snapshot,
  }
}
