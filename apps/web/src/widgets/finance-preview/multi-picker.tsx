import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDownIcon, ChevronRightIcon, MinusIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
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

import type { Option } from './controls'

type MultiPickerOption = Option & { parent?: string; branch?: boolean; mixed?: boolean }

const multiPickerStyles = {
  popup: 'border-foreground/25 shadow-xl gap-0 overflow-y-auto p-0',
  search: 'shrink-0 border-b bg-muted/50 p-3',
  list: 'max-h-56 min-h-0 overflow-y-auto not-empty:p-1.5',
  footer: 'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-muted/50 p-2',
}

export function MultiPicker({
  title,
  items,
  values,
  change,
  remote,
  reset,
  summary,
  tree,
}: {
  title?: string
  items: MultiPickerOption[]
  values: string[]
  change: (values: string[]) => void
  reset?: () => void
  summary?: string
  tree?: { count: number; searching: boolean }
  remote?: {
    options: string[]
    open: (open: boolean) => void
    search: (value: string) => void
    more?: () => void
    busy: boolean
    loadingLabel?: string
    error: unknown
  }
}) {
  const t = useTranslations('financePreview')
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const highlighted = useRef<string>(undefined)
  const options = new Map(items.map((item) => [item.value, item]))
  const count = tree?.count ?? values.length
  const visible = (remote?.options ?? items.map(({ value }) => value)).filter((value) => {
    const parent = options.get(value)?.parent
    return !tree || tree.searching || !parent || !collapsed.has(parent)
  })

  function expand(value: string, next: boolean) {
    setCollapsed((previous) => {
      const updated = new Set(previous)
      if (next) updated.delete(value)
      else updated.add(value)
      return updated
    })
  }
  const searchInput = useRef<HTMLInputElement>(null)
  function changeOpen(next: boolean) {
    setOpen(next)
    remote?.open(next)
  }
  const label = title ?? t('filterCategory')
  const id = useId()
  const summaryId = summary ? id + '-summary' : undefined
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Combobox
        multiple
        open={open}
        onOpenChange={changeOpen}
        onInputValueChange={remote?.search}
        filter={remote ? null : undefined}
        items={visible}
        onItemHighlighted={(value) => {
          highlighted.current = value
        }}
        value={values}
        onValueChange={change}
        itemToStringLabel={(value) => items.find((item) => item.value === value)?.label ?? value}
      >
        <ComboboxTrigger
          id={id}
          aria-describedby={summaryId}
          className={cn(
            'w-full min-w-0 aria-expanded:border-selection max-sm:h-11',
            tree && 'h-11'
          )}
        >
          {count ? t('selected', { count }) : t('all')}
        </ComboboxTrigger>
        <ComboboxContent aria-label={label} className={multiPickerStyles.popup}>
          <div className={multiPickerStyles.search}>
            <ComboboxInput
              ref={searchInput}
              aria-label={t('search')}
              placeholder={t('search')}
              onKeyDown={(event) => {
                const value = highlighted.current
                if (!tree || tree.searching || !value || !options.get(value)?.branch) return
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                event.preventDefault()
                event.preventBaseUIHandler()
                expand(value, event.key === 'ArrowRight')
              }}
            />
          </div>
          <ComboboxEmpty className="text-sm text-muted-foreground not-empty:p-3">
            {!remote?.busy && !remote?.error ? t('noResults') : null}
          </ComboboxEmpty>
          <ComboboxList className={multiPickerStyles.list}>
            {(value: string) => {
              const option = options.get(value)
              const branch = tree && option?.branch
              const isCollapsed = !tree?.searching && collapsed.has(value)
              return (
                <ComboboxItem
                  key={value}
                  value={value}
                  data-mixed={option?.mixed ? '' : undefined}
                  aria-description={
                    branch
                      ? [
                          t(isCollapsed ? 'branchCollapsed' : 'branchExpanded'),
                          option?.mixed && t('branchMixed'),
                        ]
                          .filter(Boolean)
                          .join(' ')
                      : undefined
                  }
                  className={cn(
                    'my-0.5 min-h-9 rounded-md px-3 pe-8 max-sm:min-h-11 data-selected:bg-selection/15 data-selected:font-medium data-selected:data-highlighted:bg-selection/25',
                    tree && option?.parent && 'ps-14',
                    tree && 'data-mixed:bg-selection/15'
                  )}
                  onClick={(event) => {
                    if (
                      !branch ||
                      tree.searching ||
                      !(event.target instanceof Element) ||
                      !event.target.closest('[data-branch-toggle]')
                    )
                      return
                    event.preventBaseUIHandler()
                    expand(value, isCollapsed)
                  }}
                >
                  {branch && (
                    <span
                      data-branch-toggle
                      className="shrink-0 p-0.5 max-sm:-ms-3 max-sm:grid max-sm:size-11 max-sm:place-items-center max-sm:p-0"
                      aria-hidden="true"
                    >
                      {isCollapsed ? (
                        <ChevronRightIcon className="size-4" />
                      ) : (
                        <ChevronDownIcon className="size-4" />
                      )}
                    </span>
                  )}
                  <span className="truncate">{option?.label ?? value}</span>
                  {tree && option?.mixed && (
                    <MinusIcon aria-hidden="true" className="absolute right-2" />
                  )}
                </ComboboxItem>
              )
            }}
          </ComboboxList>
          {remote?.busy && (
            <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
              {remote.loadingLabel ?? t('tags.loading')}
            </p>
          )}
          {remote && <ApiErrorAlert error={remote.error} />}
          {remote?.more && (
            <Button variant="outline" disabled={remote.busy} onClick={remote.more}>
              {t('loadMoreJournal')}
            </Button>
          )}
          <div className={multiPickerStyles.footer}>
            {count > 0 && (
              <Button
                type="button"
                className="me-auto max-sm:h-11"
                variant="ghost"
                onClick={() => {
                  if (reset) reset()
                  else change([])
                  searchInput.current?.focus()
                }}
              >
                {t('clear')}
              </Button>
            )}
            <Button type="button" className="max-sm:h-11" onClick={() => changeOpen(false)}>
              {t('finishSelection')}
              {count > 0 && <span className="tabular-nums">({count})</span>}
            </Button>
          </div>
        </ComboboxContent>
      </Combobox>
      {count > 0 && (
        <p id={summaryId} className="text-xs text-muted-foreground wrap-anywhere">
          {summary ??
            items
              .filter(
                (item) =>
                  values.includes(item.value) &&
                  (!tree || !item.parent || !values.includes(item.parent))
              )
              .map((item) => item.label)
              .join(', ')}
        </p>
      )}
    </div>
  )
}
