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
  const term = query.trim().slice(0, 80)
  const search = useDebouncedValue(term, 250)
  const results = useFinanceTags(owner, search, open)
  const selected = useSelectedFinanceTags(owner, values)
  const matches = results.data?.pages.flatMap(({ items }) => items) ?? []
  const pending = term !== search
  const tags = new Map([...(selected.data ?? []), ...matches].map(({ id, name }) => [id, name]))
  return (
    <MultiPicker
      title={t('label')}
      values={values}
      change={(next) => change(next.slice(0, 20))}
      items={[...tags].map(([value, label]) => ({ value, label }))}
      remote={{
        options: pending ? [] : matches.map(({ id }) => id),
        open: (next) => {
          setOpen(next)
          if (!next) setQuery('')
        },
        search: setQuery,
        more: results.hasNextPage ? () => void results.fetchNextPage() : undefined,
        busy: pending || results.isFetching,
        error: results.error,
      }}
    />
  )
}
