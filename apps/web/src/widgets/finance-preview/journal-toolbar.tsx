import { type ComponentProps, useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { DownloadIcon, HashIcon, RotateCcwIcon, SlidersHorizontalIcon, XIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { DebouncedSearchField } from '@/shared/ui/debounced-search-field'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover'

import { FilterBar, type Filters } from './filters'
import { tripLabel } from './model'
import { useSelectedFinanceTags } from './tag-resource'

type Props = Omit<ComponentProps<typeof FilterBar>, 'presentation' | 'availableCategories'> & {
  categories?: (kind: string) => string[]
  reset?: () => void
  textSearch?: boolean
  download?: () => void
}

export function FinanceResetButton({
  reset,
  className,
}: {
  reset?: () => void
  className?: string
}) {
  const t = useTranslations('financePreview')
  return (
    <Button
      type="button"
      size="icon"
      variant="outline"
      aria-label={t('clearFilters')}
      title={t('clearFilters')}
      disabled={!reset}
      onClick={reset}
      className={cn('size-11 sm:size-9', className)}
    >
      <RotateCcwIcon aria-hidden="true" />
    </Button>
  )
}

export function JournalToolbar({ categories, reset, download, textSearch, ...fields }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const searchId = useId()
  const { value, change, accounts, trips } = fields
  const tags = useSelectedFinanceTags(fields.tagOwner, value.tags)
  const selectedTrip = trips?.find((trip) => trip.id === value.trips)
  const chips: { label: string; remove: () => void; icon?: typeof HashIcon }[] = [
    ...(value.kind
      ? [
          {
            label: t(value.kind === 'income' ? 'income' : 'expense'),
            remove: () => change({ ...value, kind: '' }),
          },
        ]
      : []),
    ...value.categories.map((category) => ({
      label: category === 'needsReview' ? t('needsReview') : category,
      remove: () =>
        change({ ...value, categories: value.categories.filter((item) => item !== category) }),
    })),
    ...(value.tags ?? []).map((id) => ({
      icon: HashIcon,
      label: tags.data?.find((tag) => tag.id === id)?.name ?? t('tags.label'),
      remove: () => change({ ...value, tags: value.tags?.filter((item) => item !== id) }),
    })),
    ...(value.trips
      ? [
          {
            label: selectedTrip
              ? tripLabel(selectedTrip, locale)
              : t(
                  value.trips === 'without'
                    ? 'withoutTrips'
                    : value.trips === 'only'
                      ? 'onlyTrips'
                      : 'trips'
                ),
            remove: () => change({ ...value, trips: '' }),
          },
        ]
      : []),
    ...(value.account
      ? [
          {
            label: accounts.find((account) => account.id === value.account)?.name ?? t('account'),
            remove: () => change({ ...value, account: '' }),
          },
        ]
      : []),
  ]
  const showReset =
    Boolean(reset || fields.report) && (chips.length > 0 || value.query || value.period !== 'today')
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2 sm:flex lg:flex-1 lg:flex-wrap lg:gap-y-2.5">
      <h2 className="sr-only">{t(fields.report ? 'reports' : 'operations')}</h2>
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-wrap items-start gap-2 lg:contents',
          showReset && 'row-span-2'
        )}
      >
        <div
          className={cn('w-full min-w-0 sm:w-auto', fields.report && 'lg:me-auto')}
          inert={!reset}
        >
          <FilterBar {...fields} presentation="period" />
        </div>
        {textSearch && (
          <div className="w-full min-w-0 sm:w-64 max-sm:[&_input]:min-h-11 max-sm:[&_button]:min-h-11">
            <DebouncedSearchField
              identity="finance-journal"
              id={searchId}
              label={t('searchOperations')}
              placeholder={t('searchOperations')}
              clearLabel={t('clear')}
              maxLength={120}
              page={1}
              search={value.query ?? ''}
              onCommit={(query) => change({ ...value, query })}
            />
          </div>
        )}
        {chips.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:min-h-9 lg:order-last lg:min-h-0 lg:basis-full lg:gap-2">
            {chips.map(({ label, remove, icon: Icon }, index) => (
              <Button
                key={index}
                size="sm"
                className="max-sm:min-h-11 lg:border-selection/30 lg:bg-selection/15 lg:text-foreground lg:hover:bg-selection/25"
                variant="selection"
                onClick={remove}
                aria-label={t('removeFilter', { label })}
              >
                {Icon && <Icon aria-hidden="true" className="size-3.5" />}
                <span className="max-w-40 truncate">{label}</span>
                <XIcon aria-hidden="true" />
              </Button>
            ))}
            <Button
              className="hidden lg:inline-flex"
              size="sm"
              variant="outline"
              disabled={!reset}
              onClick={reset}
            >
              <RotateCcwIcon aria-hidden="true" className="size-3.5" />
              {t('resetFiltersShort')}
            </Button>
          </div>
        )}
      </div>
      {showReset && (
        <FinanceResetButton
          reset={reset}
          className={cn('col-start-3 row-start-2', chips.length > 0 && 'lg:hidden')}
        />
      )}
      <div className="col-start-2 row-start-1">
        <JournalFilterPanel
          {...fields}
          categories={categories}
          count={chips.length}
          disabled={!reset}
        />
      </div>
      {!fields.report && (
        <Button
          size="icon"
          variant="outline"
          aria-label={t('downloadOperations')}
          title={t('downloadOperations')}
          disabled={!download}
          onClick={download}
          className="col-start-3 row-start-1 size-11 sm:size-9"
        >
          <DownloadIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

export function JournalFilterPanel({
  count,
  disabled,
  categories,
  ...fields
}: Omit<Props, 'reset' | 'download'> & { count: number; disabled: boolean }) {
  const t = useTranslations('financePreview')
  const [draft, setDraft] = useState<Filters>()
  const [mobile, setMobile] = useState(false)
  const close = () => setDraft(undefined)
  const label = count ? t('activeFilters', { count }) : t('filters')
  function openChange(open: boolean, mobile: boolean) {
    setMobile(mobile)
    setDraft(open ? fields.value : undefined)
  }
  const trigger = (mobile: boolean) => (
    <Button
      size="icon"
      variant={count ? 'selection-soft' : 'outline'}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        mobile ? 'size-11 sm:hidden' : 'size-9 max-sm:hidden',
        count > 0 && 'border-selection/60'
      )}
    >
      <SlidersHorizontalIcon aria-hidden="true" />
      {count > 0 && (
        <span aria-hidden="true" className="text-xs tabular-nums">
          {count}
        </span>
      )}
    </Button>
  )
  const form = draft && (
    <>
      <FilterBar
        {...fields}
        value={draft}
        change={setDraft}
        presentation="panel"
        availableCategories={categories?.(draft.kind)}
      />
      <div className="flex justify-end gap-2 border-t pt-3">
        <Button variant="outline" className="max-sm:hidden" onClick={close}>
          {t('cancel')}
        </Button>
        <Button
          className="max-sm:h-12 max-sm:w-full"
          onClick={() => {
            fields.change(draft)
            close()
          }}
        >
          {t('applyFilters')}
        </Button>
      </div>
    </>
  )
  return (
    <>
      <Drawer
        open={Boolean(draft) && mobile}
        swipeDirection="down"
        onOpenChange={(open) => openChange(open, true)}
      >
        <DrawerTrigger render={trigger(true)} />
        <DrawerContent closeLabel={t('close')}>
          <DrawerTitle className="pe-12 font-medium">{t('filters')}</DrawerTitle>
          {form}
        </DrawerContent>
      </Drawer>
      <Popover open={Boolean(draft) && !mobile} onOpenChange={(open) => openChange(open, false)}>
        <PopoverTrigger render={trigger(false)} />
        <PopoverContent
          align="end"
          className="w-[26rem] max-w-[calc(100vw-2rem)] max-h-(--available-height) gap-4 overflow-y-auto p-4 shadow-xl ring-foreground/20"
        >
          <PopoverTitle>{t('filters')}</PopoverTitle>
          {form}
        </PopoverContent>
      </Popover>
    </>
  )
}
