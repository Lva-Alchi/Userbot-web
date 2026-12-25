/**
 * All browser requests go through the Next.js rewrite proxy (`/api/*`),
 * so the session cookie stays same-origin and is actually sent.
 */
export const API_URL = ''

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match?.[1] ? decodeURIComponent(match[1]) : null
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readCookie('csrf_token')
    if (csrf) headers.set('x-csrf-token', csrf)
  }
  const res = await fetch(`${API_URL}/api${path}`, {
    ...init,
    method,
    headers,
    credentials: 'include',
    cache: 'no-store',
  })
  if (!res.ok) {
    let message = res.statusText
    try {
      const body = (await res.json()) as { message?: string | string[] }
      if (body.message) message = Array.isArray(body.message) ? body.message.join(', ') : body.message
    } catch {
      /* keep status text */
    }
    throw new ApiError(message, res.status)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export interface Me {
  id: string
  role: string
  email: string | null
  name: string | null
  avatar?: string | null
  csrfToken: string
}

export interface Bot {
  id: string
  name: string
  channel: 'WHATSAPP' | 'TELEGRAM'
  phoneNumber: string | null
  status: string
  enabled: boolean
  telegramTokenMasked: string | null
  features: Record<string, unknown>
  lastSeen: string | null
  createdAt: string
}

export interface FeatureMeta {
  key: string
  channel: 'WHATSAPP' | 'TELEGRAM'
  label: string
  description: string
  defaults: Record<string, unknown>
}

export interface Plan {
  id: string
  name: string
  priceMonthly: number
  maxBots: number
  maxMessages: number
}

export interface AdminUser {
  id: string
  email: string
  name: string
  role: string
  avatar: string | null
  createdAt: string
}
