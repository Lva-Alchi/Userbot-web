'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useMe } from '@/lib/use-me'
import { Spinner } from '@/components/ui'

export default function Home() {
  const router = useRouter()
  const { data, isLoading, error } = useMe()

  useEffect(() => {
    if (data) router.replace('/dashboard')
    else if (error) router.replace('/login')
  }, [data, error, router])

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Spinner label={isLoading ? 'Checking session…' : 'Redirecting…'} />
    </main>
  )
}
