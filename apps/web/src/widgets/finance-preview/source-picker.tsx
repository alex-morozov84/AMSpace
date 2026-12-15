import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { PlusIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Combobox, ComboboxInput } from '@/shared/ui/combobox'
import { Label } from '@/shared/ui/label'
import { Skeleton } from '@/shared/ui/skeleton'

import { ChoicePopup } from './controls'
import type { Operation } from './model'
import { useSaveSource, useSources } from './source-resource'

export function SourcePicker({
  owner,
  value,
  change,
  manage,
}: {
  owner: QueryOwner
  value: Operation['source']
  change: (next: Operation['source']) => void
  manage?: () => void
}) {
  const t = useTranslations('financePreview.sources')
  const f = useTranslations('financePreview')
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState<string>()
  const search = useDebouncedValue(query?.trim() ?? '', 250)
  const sources = useSources(owner, open ? search : '')
  const save = useSaveSource(owner)
  const rows = sources.data?.pages.flatMap((page) => page.items) ?? []
  const selected = rows.find((item) => item.id === value?.id) ?? value
  const waiting = search !== (query?.trim() ?? '') || (sources.isPending && !sources.isPaused)
  const matches = waiting ? [] : rows.map((item) => item.name)
  const find = (name: string) => rows.find((item) => item.name === name)
  function close() {
    setQuery(undefined)
    setOpen(false)
  }
  function choose(item: Operation['source']) {
    change(item ? { id: item.id, name: item.name } : undefined)
    close()
  }
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>
        {t('from')} <span className="font-normal text-muted-foreground">{f('optional')}</span>
      </Label>
      <Combobox
        items={matches}
        filter={null}
        value={selected?.name ?? null}
        inputValue={query ?? selected?.name ?? ''}
        openOnInputClick
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
        onInputValueChange={(text, event) => {
          if (event.reason !== 'input-change') return
          setQuery(text)
          if (!text) change(undefined)
        }}
        onValueChange={(name) => {
          if (name && find(name)) choose(find(name))
        }}
      >
        <ComboboxInput
          id={id}
          onKeyDownCapture={(event) => {
            if (open && event.key === 'Escape' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.stopPropagation()
              close()
            }
          }}
          maxLength={120}
          placeholder={f('catalogInputPlaceholder')}
        />
        <ChoicePopup
          label={t('from')}
          catalogLabel={t('manage')}
          emptyCategory={false}
          canClear={!!value}
          change={() => choose(undefined)}
          openCatalog={
            manage
              ? () => {
                  close()
                  manage()
                }
              : undefined
          }
          matches={matches}
          isFavorite={(name) => !!find(name)?.favorite}
          toggleFavorite={(name, favorite) => {
            const item = find(name)
            if (item && !save.isPending) save.mutate({ id: item.id, data: { favorite } })
          }}
          nextPage={
            !waiting && sources.hasNextPage ? () => void sources.fetchNextPage() : undefined
          }
          loadingPage={sources.isFetchingNextPage}
          feedback={
            waiting ? (
              <Skeleton className="h-10" />
            ) : sources.error || save.error ? (
              <ApiErrorAlert error={sources.error ?? save.error} />
            ) : search && !sources.data?.pages[0]?.exact ? (
              <Button
                type="button"
                className="h-auto min-h-11 whitespace-normal wrap-anywhere"
                variant="outline"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose({ name: search })}
              >
                <PlusIcon aria-hidden="true" />
                {t('create', { name: search })}
              </Button>
            ) : !rows.length ? (
              <p className="p-2 text-sm text-muted-foreground">{t(search ? 'archived' : 'hint')}</p>
            ) : null
          }
        />
      </Combobox>
      {value && !value.id && (
        <p className="text-xs text-muted-foreground">{f('catalogAddOnSave')}</p>
      )}
      {!open && (
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          {rows
            .filter((row) => row.favorite)
            .slice(0, 3)
            .map((row) => (
              <Button
                type="button"
                key={row.id}
                className="max-w-full max-sm:min-h-11"
                size="sm"
                variant={value?.id === row.id ? 'selection' : 'outline'}
                aria-pressed={value?.id === row.id}
                onClick={() => choose(row)}
              >
                <span className="truncate">{row.name}</span>
              </Button>
            ))}
        </div>
      )}
    </div>
  )
}
