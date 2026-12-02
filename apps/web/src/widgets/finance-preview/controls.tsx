import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { StarIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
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
  const search = query.trim()
  const ordered = [...new Set([...(preferred ?? []), ...items])]
  const matches = ordered.filter((item) => item.toLowerCase().includes(search.toLowerCase()))
  const canCreate = search && !items.some((item) => item.toLowerCase() === search.toLowerCase())
  const active =
    choice && items.includes(choice.value) && choice.mode !== 'review' ? choice.value : null
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-1.5">
        <Combobox
          items={matches}
          filter={null}
          value={active}
          inputValue={query}
          onInputValueChange={setQuery}
          open={open}
          onOpenChange={(next) => {
            setOpen(next)
            if (next) setQuery('')
          }}
          onValueChange={(value) => {
            if (value) change({ value })
          }}
        >
          <ComboboxTrigger id={id} className="min-w-0 flex-1">
            {choice
              ? choice.value + (choice.mode === 'review' ? ' / ' + t('needsReview') : '')
              : t('choose')}
          </ComboboxTrigger>
          <ChoicePopup
            label={label}
            search={search}
            canCreate={Boolean(canCreate)}
            optional={optional}
            manage={
              manage
                ? () => {
                    setOpen(false)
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
            }}
          />
        </Combobox>
      </div>
      {favorites.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {favorites.slice(0, favoriteLimit).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={active === value ? 'selection-soft' : 'outline'}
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
  search,
  canCreate,
  optional,
  manage,
  matches,
  favorites,
  toggleFavorite,
  change,
}: {
  label: string
  search: string
  canCreate: boolean
  optional?: boolean
  manage?: () => void
  matches: string[]
  favorites: string[]
  toggleFavorite?: (value: string) => void
  change: (choice?: Choice) => void
}) {
  const t = useTranslations('financePreview')
  return (
    <ComboboxContent aria-label={label}>
      <ComboboxInput aria-label={t('search')} placeholder={t('search')} />
      <div className="grid max-h-40 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-1 overflow-y-auto">
        <ComboboxList>
          {matches.map((value) => (
            <ComboboxItem key={value} value={value} className="h-9">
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
                className="size-9"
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
      {canCreate && (
        <div className="grid gap-1.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => change({ value: search, mode: 'create' })}
          >
            {t('create', { name: search })}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => change({ value: search, mode: 'review' })}
          >
            {t('review', { name: search })}
          </Button>
        </div>
      )}
      {optional && !search && (
        <Button type="button" variant="ghost" onClick={() => change()}>
          {t('clear')}
        </Button>
      )}
      {manage && (
        <Button type="button" variant="ghost" onClick={manage}>
          {t('catalogManage')}
        </Button>
      )}
    </ComboboxContent>
  )
}
