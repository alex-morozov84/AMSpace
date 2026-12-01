'use client'

import dynamic from 'next/dynamic'

import { Skeleton } from '@/shared/ui/skeleton'

export const RecipientClient = dynamic(
  () => import('./recipient-journey').then((module) => module.RecipientClient),
  { ssr: false, loading: () => <Skeleton className="h-20 w-full" /> }
)
