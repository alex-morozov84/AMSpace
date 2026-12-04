import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type {
  FinanceCatalogRename,
  FinanceCatalogRenameCommand,
  FinanceCatalogRenameImpact,
} from '@amcore/shared'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeftIcon, PencilIcon } from 'lucide-react'

import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { DialogTitle } from '@/shared/ui/dialog'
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
  const nameInput = useRef<HTMLInputElement>(null)
  const inspect = useMutation({ mutationFn: management.inspect })
  const apply = useMutation({
    mutationFn: management.rename,
    onSuccess: ({ destination }, request) => renamed(request.from, destination),
    onError: () => inspect.reset(),
  })
  const impact = inspect.data
  const working = inspect.isPending || apply.isPending
  const request = { group, from, to: to.trim() }
  const matches = items.filter((value) => value.toLowerCase().includes(search.trim().toLowerCase()))
  useEffect(() => {
    if (from) nameInput.current?.focus()
  }, [from])

  return (
    <div className="min-h-0 space-y-3 overflow-y-auto p-1">
      <div className="flex items-center gap-2 pe-8">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="max-sm:size-11"
          disabled={working}
          aria-label={t(from ? 'catalogBackToList' : 'catalogBack')}
          title={t(from ? 'catalogBackToList' : 'catalogBack')}
          onClick={() => {
            if (!from) return back()
            setFrom('')
            inspect.reset()
            apply.reset()
          }}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <DialogTitle>{t(from ? 'catalogRename' : 'catalogManage')}</DialogTitle>
      </div>
      {from ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (working || !request.to || request.to === from) return
            if (impact) apply.mutate({ ...request, expected: impact })
            else {
              apply.reset()
              inspect.mutate(request)
            }
          }}
        >
          <Label className="grid gap-1">
            {t('catalogNewName', { name: from })}
            <Input
              ref={nameInput}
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
          <div className="flex justify-end">
            <Button
              type="submit"
              className="max-sm:min-h-12"
              disabled={working || !request.to || request.to === from}
              variant={impact?.merge ? 'destructive' : 'default'}
            >
              {t(
                impact ? (impact.merge ? 'catalogMerge' : 'catalogConfirmRename') : 'catalogRename'
              )}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Input
            aria-label={t('search')}
            placeholder={t('search')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {matches.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('noResults')}</p>
          )}
          <ul className="grid gap-1">
            {matches.map((value) => (
              <li key={value}>
                <Button
                  className="h-auto min-h-11 w-full justify-between text-start whitespace-normal"
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFrom(value)
                    setTo('')
                  }}
                >
                  {value}
                  <PencilIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
