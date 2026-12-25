'use client'

import { useQuery } from '@tanstack/react-query'
import { apiFetch, type Plan } from '@/lib/api'
import { useMe } from '@/lib/use-me'
import { Nav } from '@/components/nav'
import { Card, ErrorNote, Skeleton } from '@/components/ui'

export default function PlansPage() {
  const { data: me } = useMe()
  const plans = useQuery<Plan[]>({ queryKey: ['plans'], queryFn: () => apiFetch<Plan[]>('/plans') })

  return (
    <>
      <Nav me={me} />
      <main className="mx-auto w-full max-w-4xl p-4">
        <h1 className="mb-1 text-lg font-semibold">Plans</h1>
        <p className="mb-4 text-xs" style={{ color: 'var(--muted)' }}>
          Bot and message limits per plan. Usage counters are enforced atomically in Redis.
        </p>

        {plans.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton height={140} />
            <Skeleton height={140} />
          </div>
        ) : plans.error ? (
          <ErrorNote message={(plans.error as Error).message} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(plans.data ?? []).map((plan) => (
              <Card key={plan.id} className="p-4">
                <p className="text-sm font-semibold">{plan.name}</p>
                <p className="mt-1 text-2xl font-semibold">
                  ${(plan.priceMonthly / 100).toFixed(2)}
                  <span className="text-xs font-normal" style={{ color: 'var(--muted)' }}>
                    {' '}
                    /month
                  </span>
                </p>
                <ul className="mt-3 flex flex-col gap-1 text-xs" style={{ color: 'var(--muted)' }}>
                  <li>{plan.maxBots} bot(s)</li>
                  <li>{plan.maxMessages.toLocaleString()} messages/day</li>
                </ul>
              </Card>
            ))}
          </div>
        )}
      </main>
    </>
  )
}
