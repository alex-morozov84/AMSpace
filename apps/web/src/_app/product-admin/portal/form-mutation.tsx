'use client'

import { createContext, type ReactNode, use, useState, useTransition } from 'react'

import { useRouteProgressRouter } from '@/shared/lib/route-progress/use-route-progress-router'

type Mutation = {
  pending: boolean
  begin: () => void
  end: () => void
  refresh: () => void
}

const PortalMutation = createContext<Mutation | null>(null)

export function PortalFormMutation({ children }: { children: ReactNode }) {
  const router = useRouteProgressRouter()
  const [submitting, setSubmitting] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  return (
    <PortalMutation
      value={{
        pending: submitting || refreshing,
        begin: () => setSubmitting(true),
        end: () => setSubmitting(false),
        refresh: () => startRefresh(() => router.refresh()),
      }}
    >
      {children}
    </PortalMutation>
  )
}

export function usePortalFormMutation(): Mutation {
  const mutation = use(PortalMutation)
  if (!mutation) throw new Error('Portal form requires a mutation boundary')
  return mutation
}
