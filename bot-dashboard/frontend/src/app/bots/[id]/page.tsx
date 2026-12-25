'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch, type Bot, type FeatureMeta } from '@/lib/api'
import { useMe } from '@/lib/use-me'
import { useBotEvents } from '@/lib/use-bot-events'
import { Nav } from '@/components/nav'
import { Card, ErrorNote, Field, Skeleton, StatusBadge } from '@/components/ui'

export default function BotDetailPage() {
  const params = useParams<{ id: string }>()
  const botId = params.id
  const router = useRouter()
  const qc = useQueryClient()
  const { data: me } = useMe()
  const [error, setError] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)

  const bot = useQuery<Bot>({
    queryKey: ['bot', botId],
    queryFn: () => apiFetch<Bot>(`/bots/${botId}`),
  })

  const features = useQuery<FeatureMeta[]>({
    queryKey: ['features'],
    queryFn: () => apiFetch<FeatureMeta[]>('/features'),
  })

  const onEvent = useCallback(
    (event: { botId?: string; payload?: { status?: string; qr?: string } }) => {
      if (event.botId !== botId) return
      if (event.payload?.qr) setQr(event.payload.qr)
      if (event.payload?.status) void qc.invalidateQueries({ queryKey: ['bot', botId] })
    },
    [botId, qc]
  )
  useBotEvents(onEvent)

  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<Bot>(`/bots/${botId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setError(null)
      void qc.invalidateQueries({ queryKey: ['bot', botId] })
      void qc.invalidateQueries({ queryKey: ['bots'] })
    },
    onError: (err: Error) => setError(err.message),
  })

  const remove = useMutation({
    mutationFn: () => apiFetch(`/bots/${botId}`, { method: 'DELETE' }),
    onSuccess: () => router.replace('/dashboard'),
    onError: (err: Error) => setError(err.message),
  })

  const available = useMemo(() => (features.data ?? []).filter((f) => f.channel === bot.data?.channel), [features.data, bot.data?.channel])

  if (bot.isLoading) {
    return (
      <>
        <Nav me={me} />
        <main className="mx-auto w-full max-w-4xl p-4">
          <Skeleton height={120} />
        </main>
      </>
    )
  }

  if (bot.error || !bot.data) {
    return (
      <>
        <Nav me={me} />
        <main className="mx-auto w-full max-w-4xl p-4">
          <ErrorNote message={(bot.error as Error)?.message ?? 'Bot not found'} />
        </main>
      </>
    )
  }

  const data = bot.data

  return (
    <>
      <Nav me={me} />
      <main className="mx-auto w-full max-w-4xl p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold">{data.name}</h1>
              <StatusBadge status={data.status} />
              <span className="badge badge-idle">{data.channel}</span>
            </div>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {data.phoneNumber ?? data.telegramTokenMasked ?? 'no credentials'} · last seen{' '}
              {data.lastSeen ? new Date(data.lastSeen).toLocaleString() : 'never'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              className="btn"
              type="button"
              disabled={save.isPending}
              onClick={() => save.mutate({ enabled: !data.enabled })}
            >
              {data.enabled ? 'Disable' : 'Enable'}
            </button>
            <button
              className="btn btn-danger"
              type="button"
              disabled={remove.isPending}
              onClick={() => {
                if (confirm(`Delete ${data.name}? This cannot be undone.`)) remove.mutate()
              }}
            >
              Delete
            </button>
          </div>
        </div>

        {error ? <div className="mb-3"><ErrorNote message={error} /></div> : null}

        {qr ? (
          <Card className="mb-4 p-4">
            <p className="mb-2 text-sm font-medium">Pair this WhatsApp number</p>
            <p className="mb-3 text-xs" style={{ color: 'var(--muted)' }}>
              Open WhatsApp → Linked devices → Link a device and scan the code below.
            </p>
            <QrPreview value={qr} />
            <button className="btn mt-3" type="button" onClick={() => setQr(null)}>
              Hide code
            </button>
          </Card>
        ) : null}

        <div className="flex flex-col gap-3">
          {available.length === 0 ? (
            <Card className="p-4">
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                No features registered for {data.channel} yet.
              </p>
            </Card>
          ) : (
            available.map((feature) => (
              <FeatureCard
                key={feature.key}
                feature={feature}
                value={data.features[feature.key]}
                busy={save.isPending}
                onSave={(config) => save.mutate({ features: { [feature.key]: config } })}
              />
            ))
          )}
        </div>
      </main>
    </>
  )
}

function QrPreview({ value }: { value: string }) {
  return (
    <div className="rounded-lg p-3" style={{ background: '#fff', width: 'fit-content' }}>
      <p className="break-all font-mono text-[10px]" style={{ color: '#111', maxWidth: 260 }}>
        {value}
      </p>
    </div>
  )
}

function FeatureCard({
  feature,
  value,
  busy,
  onSave,
}: {
  feature: FeatureMeta
  value: unknown
  busy: boolean
  onSave: (config: Record<string, unknown>) => void
}) {
  const initial = useMemo(() => ({ ...feature.defaults, ...((value as Record<string, unknown>) ?? {}) }), [feature.defaults, value])
  const [draft, setDraft] = useState<Record<string, unknown>>(initial)

  useEffect(() => {
    setDraft(initial)
  }, [initial])

  const enabled = Boolean(draft['enabled'])

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{feature.label}</p>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            {feature.description}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
          />
          enabled
        </label>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {Object.entries(feature.defaults)
          .filter(([key]) => key !== 'enabled')
          .map(([key, def]) => {
            const current = draft[key]
            if (Array.isArray(def)) {
              return (
                <Field key={key} label={key}>
                  <input
                    className="input"
                    value={Array.isArray(current) ? (current as string[]).join(', ') : ''}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [key]: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }))
                    }
                    placeholder="comma separated"
                  />
                </Field>
              )
            }
            if (typeof def === 'number') {
              return (
                <Field key={key} label={key}>
                  <input
                    className="input"
                    type="number"
                    value={typeof current === 'number' ? current : 0}
                    onChange={(e) => setDraft((d) => ({ ...d, [key]: Number(e.target.value) }))}
                  />
                </Field>
              )
            }
            if (typeof def === 'boolean') {
              return (
                <Field key={key} label={key}>
                  <input
                    type="checkbox"
                    checked={Boolean(current)}
                    onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.checked }))}
                  />
                </Field>
              )
            }
            return (
              <Field key={key} label={key}>
                <input
                  className="input"
                  value={typeof current === 'string' ? current : ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                />
              </Field>
            )
          })}
      </div>

      <div className="mt-3 flex justify-end">
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => onSave(draft)}>
          Save {feature.label}
        </button>
      </div>
    </Card>
  )
}
