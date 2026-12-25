'use client'

import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { apiFetch, ApiError, type Me } from './api'

export function useMe() {
  const router = useRouter()
  const query = useQuery<Me, ApiError>({
    queryKey: ['me'],
    queryFn: () => apiFetch<Me>('/auth/me'),
    retry: false,
  })

  useEffect(() => {
    if (query.error && query.error.status === 403) router.replace('/login')
  }, [query.error, router])

  return query
}
