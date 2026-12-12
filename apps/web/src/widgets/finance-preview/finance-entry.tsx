'use client'

import dynamic from 'next/dynamic'

import { FinanceLoading } from './loading'

const Journal = dynamic(() => import('./server-journal').then((module) => module.FinanceJournal), {
  ssr: false,
  loading: FinanceLoading,
})

const Preview = dynamic(() => import('./preview').then((module) => module.FinancePreview), {
  ssr: false,
  loading: FinanceLoading,
})

export function FinanceEntry({ preview }: { preview: boolean }) {
  return preview ? <Preview /> : <Journal />
}
