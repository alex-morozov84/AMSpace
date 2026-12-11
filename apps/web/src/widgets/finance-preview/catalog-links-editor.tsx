import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeCatalogSearchKey } from '@amcore/shared'
import { PlusIcon, StarIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { DebouncedSearchField } from '@/shared/ui/debounced-search-field'
import { Label } from '@/shared/ui/label'
import { SearchField } from '@/shared/ui/search-field'

import { useCatalogEntries } from './catalog-resource'

type Category = { id: string; name: string }
export type CategoryLinks = Partial<Record<string, { favorite: boolean }>>

export function CatalogLinksEditor({
  id,
  entries,
  owner,
  kind,
  relatedTo,
  disabled,
  label,
  searchLabel,
  favoriteLabel,
  links,
  change,
}: {
  id: string
  entries: Category[]
  owner?: QueryOwner
  kind: 'expense' | 'merchant'
  relatedTo?: string
  disabled?: boolean
  label: string
  searchLabel: string
  favoriteLabel: (name: string) => string
  links: CategoryLinks
  change: (links: CategoryLinks) => void
}) {
  const t = useTranslations('financePreview')
  const catalog = useTranslations('financePreview.catalogPrototype')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState<Record<string, Category>>({})
  const resource = useCatalogEntries(
    owner,
    {
      kind,
      query,
      relatedTo,
      links: relatedTo ? (adding ? 'available' : 'linked') : undefined,
    },
    Boolean(relatedTo || adding || query)
  )
  const remote = resource.data?.pages.flatMap(({ items }) => items) ?? []
  const matches = (item: Category) =>
    financeCatalogSearchKey(item.name).includes(financeCatalogSearchKey(query.trim()))
  const visibleRemote = adding
    ? remote
    : [
        ...new Map([
          ...remote.map((item) => [item.id, item] as const),
          ...Object.values(picked)
            .filter(matches)
            .map((item) => [item.id, item] as const),
        ]).values(),
      ].filter((item) => !Object.hasOwn(links, item.id) || Boolean(links[item.id]))
  const visibleDemo = entries.filter((item) => matches(item) && (adding || Boolean(links[item.id])))

  const visible = owner ? visibleRemote : visibleDemo
  const baseline = new Map(
    remote.map((item) => [item.id, item.linked ? { favorite: item.favorite } : undefined])
  )
  function update(entry: Category, selection: CategoryLinks[string]) {
    if (owner) setPicked({ ...picked, [entry.id]: entry })
    change({ ...links, [entry.id]: selection })
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      {(adding || visible.length > 0) && (
        <p className="text-sm text-muted-foreground">{catalog('favoriteHint')}</p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setAdding(!adding)
          setQuery('')
        }}
      >
        {!adding && <PlusIcon aria-hidden="true" />}
        {catalog(adding ? 'showAttached' : kind === 'merchant' ? 'attachPlace' : 'attachCategory')}
      </Button>
      {(adding || (owner && (visible.length > 0 || query))) &&
        (owner ? (
          <DebouncedSearchField
            identity={id + '-' + adding}
            page={1}
            maxLength={120}
            id={id + '-search'}
            search={query}
            onCommit={setQuery}
            label={searchLabel}
            placeholder={searchLabel}
            clearLabel={t('clear')}
          />
        ) : (
          <SearchField
            id={id + '-search'}
            name="link-search"
            value={query}
            onValueChange={setQuery}
            onClear={() => setQuery('')}
            label={searchLabel}
            placeholder={searchLabel}
            clearLabel={t('clear')}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
            }}
          />
        ))}
      {owner && <ApiErrorAlert error={resource.error} />}
      {owner && resource.isPaused && <p role="status">{catalog('searchOffline')}</p>}
      {owner && resource.isFetching && !visible.length && <p role="status">{catalog('loading')}</p>}
      {visible.length === 0 &&
        (!owner || (!resource.isFetching && !resource.error && !resource.isPaused)) && (
          <p className="text-sm text-muted-foreground" role="status">
            {adding || query
              ? t('noResults')
              : catalog(kind === 'merchant' ? 'noAttachedPlaces' : 'noAttachedCategories')}
          </p>
        )}
      <div className="max-h-64 divide-y overflow-y-auto rounded-md border empty:hidden">
        {visible.map((category) => {
          const link = Object.hasOwn(links, category.id)
            ? links[category.id]
            : baseline.get(category.id)
          const checkboxId = id + '-' + category.id
          return (
            <div key={category.id} className="flex items-center gap-2 px-3">
              <Checkbox
                id={checkboxId}
                checked={Boolean(link)}
                onCheckedChange={(checked) =>
                  update(category, checked ? { favorite: false } : undefined)
                }
              />
              <Label htmlFor={checkboxId} className="min-h-11 flex-1 wrap-anywhere">
                {category.name}
              </Label>
              <Button
                variant="ghost"
                size="icon"
                className="max-md:size-11"
                type="button"
                disabled={!link}
                aria-label={favoriteLabel(category.name)}
                aria-pressed={link?.favorite ?? false}
                onClick={() => update(category, { favorite: !link?.favorite })}
              >
                <StarIcon
                  className={link?.favorite ? 'fill-current' : undefined}
                  aria-hidden="true"
                />
              </Button>
            </div>
          )
        })}
      </div>
      {owner && resource.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          disabled={resource.isFetchingNextPage}
          onClick={() => void resource.fetchNextPage()}
        >
          {t('loadMoreJournal')}
        </Button>
      )}
    </fieldset>
  )
}
