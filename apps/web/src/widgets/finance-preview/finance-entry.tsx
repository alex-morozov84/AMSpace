'use client'

import dynamic from 'next/dynamic'

import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs } from '@/shared/ui/tabs'

import { FinanceNavigation } from './navigation'
import { useFinancePanel } from './use-finance-panel'

function FinanceEntryLoading() {
  const [panel] = useFinancePanel()

  return (
    <Tabs value={panel} className="gap-4" aria-busy="true">
      <FinanceNavigation panel={panel} />
      <Skeleton className="h-20 w-full" />
    </Tabs>
  )
}

const Journal = dynamic(() => import('./server-journal').then((module) => module.FinanceJournal), {
  ssr: false,
  loading: FinanceEntryLoading,
})

const Preview = dynamic(() => import('./preview').then((module) => module.FinancePreview), {
  ssr: false,
  loading: FinanceEntryLoading,
})

export function FinanceEntry({ preview }: { preview: boolean }) {
  return preview ? <Preview /> : <Journal />
}
