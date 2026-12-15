import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  financeCatalogChoiceSchema,
  financeCatalogNameKey,
  financeCatalogSearchKey,
} from '@amcore/shared'
import { PencilIcon, StarIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { cn } from '@/shared/lib/utils'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/shared/ui/combobox'
import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/shared/ui/select'

import { useCatalogEntries } from './catalog-resource'
import type { Choice } from './model'

export type Option = { value: string; label: string }

const filterPopup = 'border-foreground/25 shadow-xl'

export function FieldSelect({
  label,
  items,
  value,
  change,
  compact,
}: {
  label: string
  items: Option[]
  value: string
  compact?: boolean
  change: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id} className={compact ? 'sr-only' : undefined}>
        {label}
      </Label>
      <Select items={items} value={value} onValueChange={(next) => next !== null && change(next)}>
        <SelectTrigger
          id={id}
          className={compact ? 'h-11 w-full min-w-0 sm:h-9' : 'w-full min-w-0 max-sm:h-11'}
        >
          <span className="truncate">{items.find((item) => item.value === value)?.label}</span>
        </SelectTrigger>
        <SelectContent className={filterPopup}>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function MultiPicker({
  title,
  items,
  values,
  change,
  remote,
}: {
  title?: string
  items: Option[]
  values: string[]
  change: (values: string[]) => void
  remote?: {
    options: string[]
    open: (open: boolean) => void
    search: (value: string) => void
    more?: () => void
    busy: boolean
    error: unknown
  }
}) {
  const t = useTranslations('financePreview')
  const [open, setOpen] = useState(false)
  const searchInput = useRef<HTMLInputElement>(null)
  function changeOpen(next: boolean) {
    setOpen(next)
    remote?.open(next)
  }
  const label = title ?? t('filterCategory')
  const id = useId()
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Combobox
        multiple
        open={open}
        onOpenChange={changeOpen}
        onInputValueChange={remote?.search}
        filter={remote ? null : undefined}
        items={remote?.options ?? items.map((item) => item.value)}
        value={values}
        onValueChange={change}
        itemToStringLabel={(value) => items.find((item) => item.value === value)?.label ?? value}
      >
        <ComboboxTrigger
          id={id}
          className="w-full min-w-0 aria-expanded:border-selection max-sm:h-11"
        >
          {values.length ? t('selected', { count: values.length }) : t('all')}
        </ComboboxTrigger>
        <ComboboxContent
          aria-label={label}
          className={cn(filterPopup, 'gap-0 overflow-y-auto p-0')}
        >
          <div className="shrink-0 border-b bg-muted/50 p-3">
            <ComboboxInput ref={searchInput} aria-label={t('search')} placeholder={t('search')} />
          </div>
          <ComboboxEmpty className="text-sm text-muted-foreground not-empty:p-3">
            {!remote?.busy && !remote?.error ? t('noResults') : null}
          </ComboboxEmpty>
          <ComboboxList className="max-h-56 min-h-0 overflow-y-auto not-empty:p-1.5">
            {(value: string) => (
              <ComboboxItem
                key={value}
                value={value}
                className="my-0.5 min-h-9 rounded-md px-3 pe-8 max-sm:min-h-11 data-selected:bg-selection/15 data-selected:font-medium data-selected:data-highlighted:bg-selection/25"
              >
                <span className="truncate">
                  {items.find((item) => item.value === value)?.label ?? value}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
          {remote?.busy && (
            <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
              {t('tags.loading')}
            </p>
          )}
          {remote && <ApiErrorAlert error={remote.error} />}
          {remote?.more && (
            <Button variant="outline" disabled={remote.busy} onClick={remote.more}>
              {t('loadMoreJournal')}
            </Button>
          )}
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-muted/50 p-2">
            {values.length > 0 && (
              <Button
                type="button"
                className="me-auto max-sm:h-11"
                variant="ghost"
                onClick={() => {
                  change([])
                  searchInput.current?.focus()
                }}
              >
                {t('clear')}
              </Button>
            )}
            <Button type="button" className="max-sm:h-11" onClick={() => changeOpen(false)}>
              {t('finishSelection')}
              {values.length > 0 && <span className="tabular-nums">({values.length})</span>}
            </Button>
          </div>
        </ComboboxContent>
      </Combobox>
      {values.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {items
            .filter((item) => values.includes(item.value))
            .map((item) => item.label)
            .join(', ')}
        </p>
      )}
    </div>
  )
}

export function resolveCatalogChoice(
  choice: Choice | undefined,
  items: string[]
): Choice | undefined {
  const value = choice?.value.trim()
  if (!value) return undefined
  if (choice?.mode !== 'create') return { value, mode: choice?.mode }

  const key = financeCatalogNameKey(value)
  const existing = items.find((item) => financeCatalogNameKey(item) === key)
  return existing ? { value: existing } : { value, mode: 'create' }
}

export function ChoicePicker({
  payee = false,
  label,
  items,
  choice,
  favorites,
  preferred,
  favoriteLimit,
  toggleFavorite,
  canFavorite,
  change,
  choose,
  optional,
  openCatalog,
  serverSearch,
}: {
  payee?: boolean
  label: string
  items: string[]
  choice?: Choice
  favorites: string[]
  preferred?: string[]
  favoriteLimit?: number
  canFavorite?: (value: string) => boolean
  toggleFavorite?: (value: string, favorite: boolean) => void
  change: (choice?: Choice) => void
  choose?: (choice: Choice, linked?: boolean) => void
  optional?: boolean
  openCatalog?: () => void
  serverSearch?: {
    owner: QueryOwner
    kind: 'expense' | 'merchant' | 'income'
    relatedCategory?: string
  }
}) {
  const t = useTranslations('financePreview')
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const search = financeCatalogNameKey(query.trim())
  const debouncedSearch = useDebouncedValue(query.trim(), 250)
  const resource = useCatalogEntries(
    serverSearch?.owner,
    {
      kind: serverSearch?.kind ?? 'expense',
      relatedCategory: serverSearch?.relatedCategory,
      query: debouncedSearch,
    },
    Boolean(open && search && debouncedSearch)
  )
  const remote = serverSearch && query.trim() === debouncedSearch ? resource.data : undefined
  const remoteEntries = remote?.pages.flatMap(({ items }) => items) ?? []
  const isFavorite = (value: string) =>
    remoteEntries.find(({ name }) => name === value)?.favorite ?? favorites.includes(value)
  const fullSearch = Boolean(serverSearch && search)
  const waiting = fullSearch && (resource.isFetching || query.trim() !== debouncedSearch)
  const offline = fullSearch && resource.isPaused
  const ordered = [
    ...new Set([
      ...(preferred ? favorites : []),
      ...(preferred ?? []),
      ...(search || !preferred ? items : []),
    ]),
  ]
  const localMatches = ordered.filter((item) =>
    financeCatalogSearchKey(item).includes(financeCatalogSearchKey(search))
  )
  const matches = remote
    ? remoteEntries.map(({ name }) => name)
    : fullSearch && !offline
      ? []
      : localMatches
  const resolved = resolveCatalogChoice(choice, items)
  const active =
    resolved && !resolved.mode && items.includes(resolved.value) ? resolved.value : null
  const hint =
    resolved?.mode === 'create'
      ? t('catalogAddOnSave')
      : resolved?.mode === 'review'
        ? t('catalogOnlyThisOperation')
        : undefined
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Combobox
        items={matches}
        filter={null}
        value={active}
        inputValue={choice?.value ?? ''}
        openOnInputClick
        open={open && (fullSearch || !search || matches.length > 0)}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setQuery('')
        }}
        onInputValueChange={(value, details) => {
          if (details.reason !== 'input-change') return
          setQuery(value)
          change(value ? { value, mode: 'create' } : undefined)
        }}
        onValueChange={(value) => {
          if (value)
            (choose ?? change)({ value }, remoteEntries.find(({ name }) => name === value)?.linked)
        }}
      >
        <ComboboxInput
          id={id}
          placeholder={t(payee ? 'payeePlaceholder' : 'catalogInputPlaceholder')}
          maxLength={financeCatalogChoiceSchema.shape.value.maxLength ?? undefined}
          aria-describedby={hint ? id + '-hint' : undefined}
        />
        <ChoicePopup
          label={label}
          catalogLabel={t(payee ? 'editPayees' : 'openCatalog')}
          emptyCategory={Boolean(payee && preferred && !search && matches.length === 0)}
          canClear={optional && Boolean(choice?.value)}
          openCatalog={
            openCatalog
              ? () => {
                  setOpen(false)
                  setQuery('')
                  openCatalog()
                }
              : undefined
          }
          matches={matches}
          feedback={
            fullSearch &&
            (resource.error ? (
              <ApiErrorAlert error={resource.error} />
            ) : (
              <p className="px-2 py-1 text-sm text-muted-foreground" role="status">
                {offline
                  ? t('catalogPrototype.searchOffline')
                  : waiting
                    ? t('catalogPrototype.loading')
                    : matches.length === 0
                      ? t('noResults')
                      : null}
              </p>
            ))
          }
          nextPage={
            remote && resource.hasNextPage ? () => void resource.fetchNextPage() : undefined
          }
          loadingPage={resource.isFetchingNextPage}
          isFavorite={isFavorite}
          toggleFavorite={toggleFavorite}
          canFavorite={(value) =>
            remoteEntries.find(({ name }) => name === value)?.linked ||
            (canFavorite?.(value) ?? true)
          }
          change={(next) => {
            change(next)
            setOpen(false)
            setQuery('')
          }}
        />
      </Combobox>
      {resolved?.mode && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p id={id + '-hint'} className="text-xs text-muted-foreground">
            {hint}
          </p>
          <Label className="min-h-9 cursor-pointer gap-1.5 text-xs font-normal max-sm:min-h-11">
            <Checkbox
              checked={resolved.mode === 'review'}
              onCheckedChange={(checked) => {
                change({ value: resolved.value, mode: checked ? 'review' : 'create' })
                setOpen(false)
                setQuery('')
              }}
            />
            {t('needsReview')}
          </Label>
        </div>
      )}
      {favorites.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {favorites.slice(0, favoriteLimit).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              className={cn(
                'max-sm:min-h-11',
                active === value &&
                  'bg-[color-mix(in_oklch,var(--primary)_88%,var(--background))] text-[var(--primary-foreground)] hover:bg-[var(--primary)]'
              )}
              variant={active === value ? 'selection' : 'outline'}
              aria-pressed={active === value}
              onClick={() => (choose ?? change)({ value })}
            >
              {value}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ChoicePopup({
  label,
  catalogLabel,
  emptyCategory,
  canClear,
  openCatalog,
  matches,
  isFavorite,
  toggleFavorite,
  canFavorite,
  change,
  feedback,
  nextPage,
  loadingPage,
}: {
  label: string
  catalogLabel: string
  feedback?: React.ReactNode
  nextPage?: () => void
  loadingPage?: boolean
  emptyCategory: boolean
  canClear?: boolean
  openCatalog?: () => void
  matches: string[]
  isFavorite: (value: string) => boolean
  canFavorite?: (value: string) => boolean
  toggleFavorite?: (value: string, favorite: boolean) => void
  change: (choice?: Choice) => void
}) {
  const t = useTranslations('financePreview')
  return (
    <ComboboxContent aria-label={label}>
      {emptyCategory && (
        <p className="px-2 py-1 text-sm text-muted-foreground">{t('catalogNoCategoryPlaces')}</p>
      )}
      <div className="grid max-h-40 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-1 overflow-y-auto">
        <ComboboxList>
          {matches.map((value) => (
            <ComboboxItem key={value} value={value} className="h-9 max-sm:min-h-11">
              <span className="truncate">{value}</span>
            </ComboboxItem>
          ))}
        </ComboboxList>
        <div className="grid">
          {toggleFavorite &&
            matches.map((value) =>
              canFavorite && !canFavorite(value) ? (
                <span key={value} className="size-9 max-sm:size-11" aria-hidden="true" />
              ) : (
                <Button
                  key={value}
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-9 max-sm:size-11"
                  aria-pressed={isFavorite(value)}
                  aria-label={t('favorite', { name: value })}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => toggleFavorite(value, !isFavorite(value))}
                >
                  <StarIcon aria-hidden="true" fill={isFavorite(value) ? 'currentColor' : 'none'} />
                </Button>
              )
            )}
        </div>
      </div>
      {feedback}
      {nextPage && (
        <Button
          type="button"
          variant="ghost"
          disabled={loadingPage}
          onMouseDown={(event) => event.preventDefault()}
          onClick={nextPage}
        >
          {t('loadMoreJournal')}
        </Button>
      )}
      {canClear && (
        <Button type="button" variant="ghost" className="max-sm:min-h-11" onClick={() => change()}>
          {t('clear')}
        </Button>
      )}
      {openCatalog && (
        <Button type="button" variant="outline" className="max-sm:min-h-11" onClick={openCatalog}>
          <PencilIcon aria-hidden="true" />
          {catalogLabel}
        </Button>
      )}
    </ComboboxContent>
  )
}
