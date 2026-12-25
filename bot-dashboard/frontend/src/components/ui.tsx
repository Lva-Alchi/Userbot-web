'use client'

import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    CONNECTED: 'badge-ok',
    CONNECTING: 'badge-warn',
    STARTING: 'badge-warn',
    FAILED: 'badge-err',
    OFFLINE: 'badge-idle',
    DISABLED: 'badge-idle',
  }
  return <span className={`badge ${map[status] ?? 'badge-idle'}`}>{status}</span>
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
      <span
        className="inline-block h-3 w-3 rounded-full border-2 border-current border-t-transparent"
        style={{ animation: 'spin 0.8s linear infinite' }}
      />
      {label ?? 'Loading…'}
      <style>{'@keyframes spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  )
}

export function Skeleton({ height = 64 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} />
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="py-10 text-center">
      <p className="text-sm font-medium">{title}</p>
      {hint ? (
        <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p className="rounded-lg px-3 py-2 text-xs" style={{ background: '#2a0b0b', color: '#fca5a5', border: '1px solid #7f1d1d' }}>
      {message}
    </p>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  )
}
