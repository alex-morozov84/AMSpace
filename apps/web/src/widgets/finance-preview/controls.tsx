import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeCatalogChoiceSchema, financeCatalogNameKey } from '@amcore/shared'
import { StarIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/shared/ui/combobox'
import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/shared/ui/select'

import type { Choice } from './model'

export type Option = { value: string; label: string }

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
          className={compact ? 'h-11 w-full min-w-0 sm:h-9' : 'w-full min-w-0'}
        >
          <span className="truncate">{items.find((item) => item.value === value)?.label}</span>
        </SelectTrigger>
        <SelectContent>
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
  items,
  values,
  change,
}: {
  items: Option[]
  values: string[]
  change: (values: string[]) => void
}) {
  const t = useTranslations('financePreview')
  const label = t('filterCategory')
  const id = useId()
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Combobox
        multiple
        items={items.map((item) => item.value)}
        value={values}
        onValueChange={change}
        itemToStringLabel={(value) => items.find((item) => item.value === value)?.label ?? value}
      >
        <ComboboxTrigger id={id} className="w-full min-w-0">
          {values.length ? t('selected', { count: values.length }) : t('all')}
        </ComboboxTrigger>
        <ComboboxContent aria-label={label}>
          <ComboboxInput aria-label={t('search')} placeholder={t('search')} />
          <ComboboxList className="max-h-48 overflow-y-auto">
            {(value: string) => (
              <ComboboxItem key={value} value={value}>
                {items.find((item) => item.value === value)?.label ?? value}
              </ComboboxItem>
            )}
          </ComboboxList>
          <Button variant="outline" onClick={() => change([])}>
            {t('clear')}
          </Button>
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
  label,
  items,
  choice,
  favorites,
  preferred,
  favoriteLimit,
  toggleFavorite,
  change,
  optional,
  manage,
}: {
  label: string
  items: string[]
  choice?: Choice
  favorites: string[]
  preferred?: string[]
  favoriteLimit?: number
  toggleFavorite?: (value: string) => void
  change: (choice?: Choice) => void
  optional?: boolean
  manage?: () => void
}) {
  const t = useTranslations('financePreview')
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const search = financeCatalogNameKey(query.trim())
  const ordered = [
    ...new Set([
      ...(preferred ? favorites : []),
      ...(preferred ?? []),
      ...(search || !preferred ? items : []),
    ]),
  ]
  const matches = ordered.filter((item) => financeCatalogNameKey(item).includes(search))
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
        open={open && (!search || matches.length > 0)}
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
          if (value) change({ value })
        }}
      >
        <ComboboxInput
          id={id}
          placeholder={t('catalogInputPlaceholder')}
          maxLength={financeCatalogChoiceSchema.shape.value.maxLength ?? undefined}
          aria-describedby={hint ? id + '-hint' : undefined}
        />
        <ChoicePopup
          label={label}
          emptyCategory={Boolean(preferred && !search && matches.length === 0)}
          canClear={optional && Boolean(choice?.value)}
          manage={
            manage
              ? () => {
                  setOpen(false)
                  setQuery('')
                  manage()
                }
              : undefined
          }
          matches={matches}
          favorites={favorites}
          toggleFavorite={toggleFavorite}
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
                  'bg-[color-mix(in_oklch,var(--finance-accent)_88%,var(--background))] text-[var(--finance-accent-foreground)] hover:bg-[var(--finance-accent)]'
              )}
              variant={active === value ? 'selection' : 'outline'}
              aria-pressed={active === value}
              onClick={() => change({ value })}
            >
              {value}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

function ChoicePopup({
  label,
  emptyCategory,
  canClear,
  manage,
  matches,
  favorites,
  toggleFavorite,
  change,
}: {
  label: string
  emptyCategory: boolean
  canClear?: boolean
  manage?: () => void
  matches: string[]
  favorites: string[]
  toggleFavorite?: (value: string) => void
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
            matches.map((value) => (
              <Button
                key={value}
                type="button"
                size="icon"
                variant="ghost"
                className="size-9 max-sm:size-11"
                aria-pressed={favorites.includes(value)}
                aria-label={t('favorite', { name: value })}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleFavorite(value)}
              >
                <StarIcon
                  aria-hidden="true"
                  fill={favorites.includes(value) ? 'currentColor' : 'none'}
                />
              </Button>
            ))}
        </div>
      </div>
      {canClear && (
        <Button type="button" variant="ghost" className="max-sm:min-h-11" onClick={() => change()}>
          {t('clear')}
        </Button>
      )}
      {manage && (
        <Button type="button" variant="ghost" className="max-sm:min-h-11" onClick={manage}>
          {t('catalogManage')}
        </Button>
      )}
    </ComboboxContent>
  )
}
