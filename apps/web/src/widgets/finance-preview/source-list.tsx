import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronRightIcon, PlusIcon, StarIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DebouncedSearchField } from '@/shared/ui/debounced-search-field'

import { CatalogListSkeleton } from './catalog-loading'
import { SourceEditor } from './source-editor'
import { useSaveSource, useSources } from './source-resource'

export function SourceList({ owner, archived }: { owner: QueryOwner; archived: boolean }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string>()
  const t = useTranslations('financePreview.sources')
  const f = useTranslations('financePreview')
  const c = useTranslations('financePreview.catalogPrototype')
  const resource = useSources(owner, query, archived)
  const rows = resource.data?.pages.flatMap((page) => page.items) ?? []
  const save = useSaveSource(owner)
  return (
    <>
      {archived && <h2 className="text-lg font-semibold">{c('archive')}</h2>}
      <div className="flex flex-wrap gap-2">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <DebouncedSearchField
            id={id}
            identity={id}
            page={1}
            search={query}
            onCommit={setQuery}
            label={t('search')}
            placeholder={t('search')}
            clearLabel={f('clear')}
            maxLength={120}
          />
        </div>
        {!archived && (
          <Button className="h-9 max-sm:w-full" onClick={() => setEditing('')}>
            <PlusIcon />
            {t('add')}
          </Button>
        )}
      </div>
      <ApiErrorAlert error={resource.error ?? save.error} />
      {resource.isPaused ? (
        <p role="status">{c('searchOffline')}</p>
      ) : resource.isPending ? (
        <CatalogListSkeleton places income />
      ) : rows.length ? (
        <Card className="gap-0 overflow-hidden rounded-xl py-0">
          <ul className="divide-y">
            {rows.map((item) => {
              const pending = save.isPending && save.variables.id === item.id
              const pressed =
                pending && 'favorite' in save.variables.data
                  ? save.variables.data.favorite
                  : item.favorite
              return (
                <li className="flex items-center" key={item.id}>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="ms-0.5 size-11"
                    aria-pressed={pressed}
                    aria-label={f('favorite', { name: item.name })}
                    focusableWhenDisabled={!archived}
                    disabled={archived || save.isPending}
                    onClick={() => save.mutate({ id: item.id, data: { favorite: !pressed } })}
                  >
                    <StarIcon
                      className={pressed ? 'fill-current text-primary' : 'text-muted-foreground'}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={pending}
                    className="h-auto min-h-12 min-w-0 flex-1 justify-between rounded-none py-2 ps-0.5 pe-4 text-start font-normal whitespace-normal"
                    onClick={() => setEditing(item.id)}
                  >
                    <span className="min-w-0 wrap-anywhere">{item.name}</span>
                    <ChevronRightIcon className="text-muted-foreground" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      ) : (
        !resource.error && (
          <Card className="px-5 text-sm text-muted-foreground">
            {query ? t('none') : archived ? c('emptyArchive') : t('hint')}
          </Card>
        )
      )}
      {resource.hasNextPage && (
        <Button
          variant="outline"
          disabled={resource.isFetching}
          onClick={() => void resource.fetchNextPage()}
        >
          {t('more')}
        </Button>
      )}
      {editing !== undefined && (
        <SourceEditor owner={owner} id={editing || undefined} close={() => setEditing(undefined)} />
      )}
    </>
  )
}
