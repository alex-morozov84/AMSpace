import { useState } from 'react'
import { useTranslations } from 'next-intl'

import type { QueryOwner } from '@/shared/api/query-session'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'

import { MultiPicker } from './controls'
import { useFinanceTags, useSelectedFinanceTags } from './tag-resource'

export function TagFilter({
  owner,
  values,
  change,
}: {
  owner: QueryOwner
  values: string[]
  change: (values: string[]) => void
}) {
  const t = useTranslations('financePreview.tags')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query.trim().slice(0, 80), 250)
  const results = useFinanceTags(owner, search, open)
  const selected = useSelectedFinanceTags(owner, values)
  const tags = new Map(
    [...(selected.data ?? []), ...(results.data?.pages.flatMap(({ items }) => items) ?? [])].map(
      ({ id, name }) => [id, name]
    )
  )
  return (
    <MultiPicker
      title={t('label')}
      values={values}
      change={(next) => change(next.slice(0, 20))}
      items={[...tags].map(([value, label]) => ({ value, label }))}
      remote={{
        open: (next) => {
          setOpen(next)
          if (!next) setQuery('')
        },
        search: setQuery,
        more: results.hasNextPage ? () => void results.fetchNextPage() : undefined,
        busy: results.isFetching,
        error: results.error,
      }}
    />
  )
}
