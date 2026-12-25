'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useCallback, useState } from 'react'
import { apiFetch, type Bot, type FeatureMeta } from '@/lib/api'
import { useMe } from '@/lib/use-me'
import { useBotEvents } from '@/lib/use-bot-events'
import { Nav } from '@/components/nav'
import { Card, EmptyState, ErrorNote, Field, Skeleton, StatusBadge } from '@/components/ui'

export default function DashboardPage() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const bots = useQuery<Bot[]>({
    queryKey: ['bots'],
    queryFn: () => apiFetch<Bot[]>('/bots'),
  })

  const features = useQuery<FeatureMeta[]>({
    queryKey: ['features'],
    queryFn: () => apiFetch<FeatureMeta[]>('/features'),
  })

  const onEvent = useCallback(
    (event: { botId?: string; payload?: { status?: string } }) => {
      if (event.botId && event.payload?.status) void qc.invalidateQueries({ queryKey: ['bots'] })
    },
    [qc]
  )
  useBotEvents(onEvent)

  const createBot = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<Bot>('/bots', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCreating(false)
      setError(null)
      void qc.invalidateQueries({ queryKey: ['bots'] })
    },
    onError: (err: Error) => setError(err.message),
  })

  return (
    <>
      <Nav me={me} />
      <main className="mx-auto w-full max-w-5xl p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">Bots</h1>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              WhatsApp numbers and Telegram tokens, one worker lock per number.
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => setCreating((v) => !v)} type="button">
            {creating ? 'Cancel' : 'New bot'}
          </button>
        </div>

        {creating ? (
          <Card className="mb-4 p-4">
            <CreateBotForm
              features={features.data ?? []}
              busy={createBot.isPending}
              error={error}
              onSubmit={(payload) => createBot.mutate(payload)}
            />
          </Card>
        ) : null}

        {bots.isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton height={84} />
            <Skeleton height={84} />
          </div>
        ) : bots.error ? (
          <ErrorNote message={(bots.error as Error).message} />
        ) : bots.data && bots.data.length > 0 ? (
          <div className="flex flex-col gap-3">
            {bots.data.map((bot) => (
              <Card key={bot.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link href={`/bots/${bot.id}`} className="font-medium hover:underline">
                        {bot.name}
                      </Link>
                      <StatusBadge status={bot.status} />
                      <span className="badge badge-idle">{bot.channel}</span>
                    </div>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                      {bot.phoneNumber ?? bot.telegramTokenMasked ?? 'no credentials'} ·{' '}
                      {Object.keys(bot.features).length} feature(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link className="btn" href={`/bots/${bot.id}`}>
                      Configure
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-4">
            <EmptyState title="No bots yet" hint="Create a WhatsApp bot with your number, or a Telegram bot with a token." />
          </Card>
        )}
      </main>
    </>
  )
}

function CreateBotForm({
  features,
  busy,
  error,
  onSubmit,
}: {
  features: FeatureMeta[]
  busy: boolean
  error: string | null
  onSubmit: (payload: Record<string, unknown>) => void
}) {
  const [name, setName] = useState('')
  const [channel, setChannel] = useState<'WHATSAPP' | 'TELEGRAM'>('WHATSAPP')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [telegramToken, setTelegramToken] = useState('')

  const available = features.filter((f) => f.channel === channel)

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({
          name,
          channel,
          ...(channel === 'WHATSAPP' ? { phoneNumber } : { telegramToken }),
          features: {},
        })
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </Field>
        <Field label="Channel">
          <select className="select" value={channel} onChange={(e) => setChannel(e.target.value as 'WHATSAPP' | 'TELEGRAM')}>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="TELEGRAM">Telegram</option>
          </select>
        </Field>
        {channel === 'WHATSAPP' ? (
          <Field label="Phone number (BYON)">
            <input className="input" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+628123456789" required />
          </Field>
        ) : (
          <Field label="Bot token">
            <input className="input" value={telegramToken} onChange={(e) => setTelegramToken(e.target.value)} placeholder="123456:ABC-DEF…" required />
          </Field>
        )}
      </div>
      <p className="text-xs" style={{ color: 'var(--muted)' }}>
        {available.length} feature(s) available for this channel. Configure them after creating the bot.
      </p>
      {error ? <ErrorNote message={error} /> : null}
      <div className="flex justify-end">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Creating…' : 'Create bot'}
        </button>
      </div>
    </form>
  )
}
