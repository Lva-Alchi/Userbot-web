'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, type AdminUser, type Bot } from '@/lib/api'
import { useMe } from '@/lib/use-me'
import { Nav } from '@/components/nav'
import { Card, ErrorNote, Skeleton, StatusBadge } from '@/components/ui'

export default function AdminPage() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const users = useQuery<AdminUser[]>({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<AdminUser[]>('/admin/users'),
    enabled: me?.role === 'ADMIN',
  })

  const bots = useQuery<Bot[]>({
    queryKey: ['admin-bots'],
    queryFn: () => apiFetch<Bot[]>('/admin/bots'),
    enabled: me?.role === 'ADMIN',
  })

  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      apiFetch(`/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    onSuccess: () => {
      setError(null)
      void qc.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: Error) => setError(err.message),
  })

  if (me && me.role !== 'ADMIN') {
    return (
      <>
        <Nav me={me} />
        <main className="mx-auto w-full max-w-4xl p-4">
          <ErrorNote message="Admin role required" />
        </main>
      </>
    )
  }

  return (
    <>
      <Nav me={me} />
      <main className="mx-auto w-full max-w-5xl p-4">
        <h1 className="mb-1 text-lg font-semibold">Admin</h1>
        <p className="mb-4 text-xs" style={{ color: 'var(--muted)' }}>
          Role changes and admin views are written to the audit log.
        </p>
        {error ? <div className="mb-3"><ErrorNote message={error} /></div> : null}

        <Card className="mb-4 overflow-x-auto p-4">
          <p className="mb-3 text-sm font-medium">Users</p>
          {users.isLoading ? (
            <Skeleton height={80} />
          ) : users.error ? (
            <ErrorNote message={(users.error as Error).message} />
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
                  <th className="py-2">Email</th>
                  <th className="py-2">Name</th>
                  <th className="py-2">Role</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {(users.data ?? []).map((u) => (
                  <tr key={u.id} style={{ borderTop: '1px solid var(--border)' }}>
                    <td className="py-2">{u.email}</td>
                    <td className="py-2">{u.name}</td>
                    <td className="py-2">{u.role}</td>
                    <td className="py-2 text-right">
                      <button
                        className="btn"
                        type="button"
                        disabled={setRole.isPending || u.id === me?.id}
                        onClick={() => setRole.mutate({ id: u.id, role: u.role === 'ADMIN' ? 'USER' : 'ADMIN' })}
                      >
                        {u.role === 'ADMIN' ? 'Make user' : 'Make admin'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-4">
          <p className="mb-3 text-sm font-medium">All bots</p>
          {bots.isLoading ? (
            <Skeleton height={80} />
          ) : bots.error ? (
            <ErrorNote message={(bots.error as Error).message} />
          ) : (
            <div className="flex flex-col gap-2">
              {(bots.data ?? []).map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{b.name}</span>
                  <span className="flex items-center gap-2">
                    <span className="badge badge-idle">{b.channel}</span>
                    <StatusBadge status={b.status} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </main>
    </>
  )
}
