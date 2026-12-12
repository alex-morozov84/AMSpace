import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeCatalogSearchKey } from '@amcore/shared'
import { PlusIcon, StarIcon, XIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { DebouncedSearchField } from '@/shared/ui/debounced-search-field'
import { Label } from '@/shared/ui/label'
import { SearchField } from '@/shared/ui/search-field'

import { changeLink } from './catalog-draft'
import { catalogLinkRow, catalogLinksList, CatalogLinksSkeleton } from './catalog-loading'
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
  saveLinks,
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
  saveLinks?: () => void
  change: (links: CategoryLinks) => void
}) {
  const t = useTranslations('financePreview')
  const catalog = useTranslations('financePreview.catalogPrototype')
  const [query, setQuery] = useState('')
  const [choosing, setChoosing] = useState(false)
  const canSaveLinks = saveLinks && Object.keys(links).length > 0
  const resource = useCatalogEntries(
    owner,
    {
      kind,
      query,
      relatedTo,
      links: relatedTo && !choosing ? 'linked' : undefined,
    },
    Boolean(relatedTo || choosing)
  )
  // Disabled queries can still contain cached rows from the main catalog.
  const remote =
    relatedTo || choosing ? (resource.data?.pages.flatMap(({ items }) => items) ?? []) : []
  const [picked, setPicked] = useState<Record<string, (typeof remote)[number]>>({})
  const baseline = new Map(
    [...Object.values(picked), ...remote].map((item) => [
      item.id,
      item.linked ? { favorite: item.favorite } : undefined,
    ])
  )
  const selection = (key: string) => (Object.hasOwn(links, key) ? links[key] : baseline.get(key))
  const matches = (item: Category) =>
    financeCatalogSearchKey(item.name).includes(financeCatalogSearchKey(query.trim()))
  const available = owner ? remote : entries.filter(matches)
  const visible = choosing
    ? available
    : [
        ...new Map(
          [...available, ...Object.values(picked)]
            .filter((item) => selection(item.id))
            .map((item) => [item.id, item])
        ).values(),
      ]
  function update(entry: Category, selection: CategoryLinks[string]) {
    if (!owner) return change({ ...links, [entry.id]: selection })
    const item = remote.find(({ id }) => id === entry.id)
    if (choosing && item) setPicked({ ...picked, [entry.id]: item })
    change(changeLink(links, entry.id, baseline.get(entry.id), selection))
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="me-auto text-sm font-medium">
          {label}
        </span>
        {canSaveLinks && (
          <Button type="button" size="sm" disabled={disabled} onClick={saveLinks}>
            {catalog(kind === 'merchant' ? 'savePlaces' : 'saveCategories')}
          </Button>
        )}
        {(!choosing || !canSaveLinks) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={choosing}
            onClick={() => {
              setChoosing(!choosing)
              setQuery('')
            }}
          >
            {!choosing && <PlusIcon aria-hidden="true" />}
            {catalog(
              choosing ? 'selectedOnly' : kind === 'merchant' ? 'choosePlaces' : 'chooseCategories'
            )}
          </Button>
        )}
      </div>
      {choosing &&
        (owner ? (
          <DebouncedSearchField
            identity={id + '-' + choosing}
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
      {owner && (choosing || relatedTo) && resource.isFetching && !visible.length && (
        <CatalogLinksSkeleton choosing={choosing} />
      )}
      {choosing &&
        visible.length === 0 &&
        (!owner || (!resource.isFetching && !resource.error && !resource.isPaused)) && (
          <p className="text-sm text-muted-foreground" role="status">
            {query ? t('noResults') : catalog(kind === 'merchant' ? 'noPlaces' : 'noCategories')}
          </p>
        )}
      <div className={catalogLinksList}>
        {visible.map((category) => {
          const link = selection(category.id)
          const checkboxId = id + '-' + category.id
          return (
            <div key={category.id} className={catalogLinkRow}>
              {choosing ? (
                <>
                  <Checkbox
                    id={checkboxId}
                    checked={Boolean(link)}
                    onCheckedChange={(checked) =>
                      update(
                        category,
                        checked ? (baseline.get(category.id) ?? { favorite: false }) : undefined
                      )
                    }
                  />
                  <Label htmlFor={checkboxId} className="min-h-11 flex-1 ps-1 wrap-anywhere">
                    {category.name}
                  </Label>
                </>
              ) : (
                <span className="min-w-0 flex-1 py-2 text-sm wrap-anywhere">{category.name}</span>
              )}
              {link && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="max-md:size-11"
                  type="button"
                  aria-label={favoriteLabel(category.name)}
                  title={favoriteLabel(category.name)}
                  aria-pressed={link.favorite}
                  onClick={() => update(category, { favorite: !link.favorite })}
                >
                  <StarIcon
                    className={link.favorite ? 'fill-current' : undefined}
                    aria-hidden="true"
                  />
                </Button>
              )}
              {!choosing && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="max-md:size-11"
                  aria-label={catalog('unlink', { name: category.name })}
                  title={catalog('unlink', { name: category.name })}
                  onClick={() => update(category, undefined)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              )}
            </div>
          )
        })}
      </div>
      {visible.some((item) => selection(item.id)) && (
        <p className="text-xs text-muted-foreground">
          {catalog(kind === 'merchant' ? 'favoriteHint' : 'categoryFavoriteHint')}
        </p>
      )}
      {owner && (choosing || relatedTo) && resource.hasNextPage && (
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
