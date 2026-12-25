'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { apiFetch, type Me } from '@/lib/api'

const links = [
  { href: '/dashboard', label: 'Bots' },
  { href: '/plans', label: 'Plans' },
]

export function Nav({ me }: { me?: Me }) {
  const pathname = usePathname()
  const router = useRouter()

  async function logout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
    } finally {
      router.replace('/login')
    }
  }

  const items = me?.role === 'ADMIN' ? [...links, { href: '/admin', label: 'Admin' }] : links

  return (
    <header
      className="sticky top-0 z-10 flex flex-wrap items-center gap-3 px-4 py-3"
      style={{ background: 'rgba(11,13,18,0.85)', borderBottom: '1px solid var(--border)', backdropFilter: 'blur(8px)' }}
    >
      <Link href="/dashboard" className="text-sm font-semibold">
        Bot Dashboard
      </Link>
      <nav className="flex flex-1 flex-wrap items-center gap-1">
        {items.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="rounded-lg px-3 py-1.5 text-sm"
            style={
              pathname === l.href
                ? { background: 'var(--panel-2)', color: 'var(--text)' }
                : { color: 'var(--muted)' }
            }
          >
            {l.label}
          </Link>
        ))}
      </nav>
      {me ? (
        <div className="flex items-center gap-3">
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            {me.email ?? me.name} · {me.role}
          </span>
          <button className="btn" onClick={logout} type="button">
            Sign out
          </button>
        </div>
      ) : null}
    </header>
  )
}
