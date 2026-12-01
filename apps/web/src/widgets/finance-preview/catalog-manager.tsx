import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type {
  FinanceCatalogRename,
  FinanceCatalogRenameCommand,
  FinanceCatalogRenameImpact,
} from '@amcore/shared'
import { useMutation } from '@tanstack/react-query'

import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export type CatalogManagement = {
  inspect: (input: FinanceCatalogRename) => Promise<FinanceCatalogRenameImpact>
  rename: (input: FinanceCatalogRenameCommand) => Promise<FinanceCatalogRenameImpact>
}

export function CatalogManager({
  group,
  items,
  management,
  back,
  renamed,
}: {
  group: FinanceCatalogRename['group']
  items: string[]
  management: CatalogManagement
  back: () => void
  renamed: (from: string, to: string) => void
}) {
  const t = useTranslations('financePreview')
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const inspect = useMutation({ mutationFn: management.inspect })
  const apply = useMutation({
    mutationFn: management.rename,
    onSuccess: ({ destination }, request) => renamed(request.from, destination),
    onError: () => inspect.reset(),
  })
  const impact = inspect.data
  const working = inspect.isPending || apply.isPending
  const request = { group, from, to: to.trim() }

  return (
    <div className="min-h-0 space-y-3 overflow-y-auto p-1">
      <Button type="button" variant="ghost" disabled={working} onClick={back}>
        {t('catalogBack')}
      </Button>
      {from ? (
        <div className="space-y-3">
          <Label className="grid gap-1">
            {t('catalogNewName', { name: from })}
            <Input
              value={to}
              maxLength={120}
              disabled={working}
              onChange={(event) => {
                setTo(event.target.value)
                inspect.reset()
                apply.reset()
              }}
            />
          </Label>
          {impact && (
            <p role="status">
              {t(impact.merge ? 'catalogMergeImpact' : 'catalogRenameImpact', {
                operations: impact.operations,
                destination: impact.destination,
                from,
              })}
            </p>
          )}
          <ApiErrorAlert error={apply.error ?? inspect.error} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={working}
              onClick={() => {
                setFrom('')
                inspect.reset()
                apply.reset()
              }}
            >
              {t('catalogBackToList')}
            </Button>
            <Button
              type="button"
              disabled={working || !request.to || request.to === from}
              variant={impact?.merge ? 'destructive' : 'default'}
              onClick={() => {
                if (impact) apply.mutate({ ...request, expected: impact })
                else {
                  apply.reset()
                  inspect.mutate(request)
                }
              }}
            >
              {t(impact ? (impact.merge ? 'catalogMerge' : 'catalogRename') : 'catalogCheck')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Input
            aria-label={t('search')}
            placeholder={t('search')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <ul className="grid gap-1">
            {items
              .filter((value) => value.toLowerCase().includes(search.trim().toLowerCase()))
              .map((value) => (
                <li key={value}>
                  <Button
                    className="h-auto min-h-11 w-full justify-start whitespace-normal"
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFrom(value)
                      setTo(value)
                    }}
                  >
                    {value}
                  </Button>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  )
}
