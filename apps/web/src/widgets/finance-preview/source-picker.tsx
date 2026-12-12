import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDownIcon, PencilIcon, PlusIcon, StarIcon, XIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog'
import { SearchField } from '@/shared/ui/search-field'
import { Skeleton } from '@/shared/ui/skeleton'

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
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query.trim(), 250)
  const id = useId()
  const sources = useSources(owner, open ? search : '')
  const save = useSaveSource(owner)
  const rows = sources.data?.pages.flatMap((page) => page.items) ?? []
  const selected = rows.find((item) => item.id === value?.id) ?? value
  function choose(item: Operation['source']) {
    change(item ? { id: item.id, name: item.name } : undefined)
    setQuery('')
    setOpen(false)
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span id={id} className="text-sm font-medium">
          {t('from')} <span className="font-normal text-muted-foreground">{f('optional')}</span>
        </span>
        {manage && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('manage')}
            title={t('manage')}
            onClick={manage}
          >
            <PencilIcon />
          </Button>
        )}
      </div>
      <div className="flex gap-1">
        <Button
          type="button"
          variant="outline"
          aria-labelledby={id + ' ' + id + '-value'}
          aria-haspopup="dialog"
          className="h-9 min-w-0 flex-1 justify-between px-3 font-normal"
          onClick={() => setOpen(true)}
        >
          <span className="truncate" id={id + '-value'}>
            {selected?.name ?? t('choose')}
          </span>
          <ChevronDownIcon />
        </Button>
        {value && (
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"
            aria-label={t('clear')}
            onClick={() => choose(undefined)}
          >
            <XIcon />
          </Button>
        )}
      </div>
      {!open && (
        <div className="flex flex-wrap gap-1 empty:hidden">
          {sources.isPending && !sources.isPaused ? (
            <Skeleton className="h-7 w-32" />
          ) : (
            rows
              .filter((item) => item.favorite && item.id !== value?.id)
              .slice(0, 3)
              .map((item) => (
                <Button
                  type="button"
                  className="max-w-full"
                  variant="secondary"
                  size="sm"
                  key={item.id}
                  onClick={() => choose(item)}
                >
                  <span className="truncate">{item.name}</span>
                </Button>
              ))
          )}
        </div>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setQuery('')
        }}
      >
        <DialogContent
          closeLabel={f('close')}
          className="flex max-h-[85dvh] flex-col max-md:[&_button]:min-h-11"
        >
          <DialogTitle>{t('from')}</DialogTitle>
          <SearchField
            id={id + '-search'}
            name="sourceSearch"
            maxLength={120}
            value={query}
            onValueChange={setQuery}
            onClear={() => setQuery('')}
            label={t('search')}
            placeholder={t('search')}
            clearLabel={f('clear')}
          />
          <ApiErrorAlert error={sources.error ?? save.error} />
          <div className="min-h-0 divide-y overflow-y-auto">
            {search !== query.trim() || (sources.isPending && !sources.isPaused) ? (
              <Skeleton className="h-12 w-full" />
            ) : (
              <>
                {rows.map((item) => (
                  <div key={item.id} className="flex items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-pressed={item.favorite}
                      aria-label={f('favorite', { name: item.name })}
                      focusableWhenDisabled
                      disabled={save.isPending}
                      onClick={() =>
                        save.mutate({ id: item.id, data: { favorite: !item.favorite } })
                      }
                    >
                      <StarIcon
                        className={
                          item.favorite ? 'fill-current text-primary' : 'text-muted-foreground'
                        }
                      />
                    </Button>
                    <Button
                      type="button"
                      className="h-auto min-h-11 min-w-0 flex-1 justify-start text-start whitespace-normal wrap-anywhere"
                      variant={item.id === value?.id ? 'selection-soft' : 'ghost'}
                      onClick={() => choose(item)}
                    >
                      {item.name}
                    </Button>
                  </div>
                ))}
                {sources.hasNextPage && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={sources.isFetching}
                    onClick={() => void sources.fetchNextPage()}
                  >
                    {t('more')}
                  </Button>
                )}
                {!rows.length && !sources.error && (
                  <p className="py-3 text-sm text-muted-foreground">
                    {t(sources.data?.pages[0]?.exact ? 'archived' : search ? 'none' : 'hint')}
                  </p>
                )}
                {search && !sources.data?.pages[0]?.exact && !sources.error && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 w-full whitespace-normal wrap-anywhere"
                    onClick={() => choose({ name: search })}
                  >
                    <PlusIcon />
                    {t('create', { name: search })}
                  </Button>
                )}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
