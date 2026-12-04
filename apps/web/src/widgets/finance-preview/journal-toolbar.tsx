import { type ComponentProps, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { DownloadIcon, RotateCcwIcon, SlidersHorizontalIcon, XIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover'

import { FilterBar, type Filters } from './filters'
import { tripLabel } from './model'
import { useCloseRequest } from './use-close-request'

type Props = Omit<ComponentProps<typeof FilterBar>, 'presentation' | 'availableCategories'> & {
  categories?: (kind: string) => string[]
  reset?: () => void
  download?: () => void
}

export function JournalToolbar({ categories, reset, download, ...fields }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const { value, change, accounts, trips } = fields
  const selectedTrip = trips?.find((trip) => trip.id === value.trips)
  const chips = [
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
  const canReset = Boolean(reset) && (chips.length > 0 || value.period !== 'today')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2 sm:flex">
      <h2 className="sr-only">{t('operations')}</h2>
      <div
        className={cn('flex min-w-0 flex-1 flex-wrap items-start gap-2', canReset && 'row-span-2')}
      >
        <div className="w-full min-w-0 sm:w-auto" inert={!reset}>
          <FilterBar {...fields} presentation="period" />
        </div>
        {chips.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:min-h-9">
            {chips.map(({ label, remove }, index) => (
              <Button
                key={index}
                size="sm"
                className="max-sm:min-h-11"
                variant="selection"
                onClick={remove}
                aria-label={t('removeFilter', { label })}
              >
                <span className="max-w-40 truncate">{label}</span>
                <XIcon aria-hidden="true" />
              </Button>
            ))}
          </div>
        )}
      </div>
      {canReset && (
        <Button
          size="icon"
          variant="outline"
          aria-label={t('clearFilters')}
          title={t('clearFilters')}
          onClick={reset}
          className="col-start-3 row-start-2 size-11 sm:size-9"
        >
          <RotateCcwIcon aria-hidden="true" />
        </Button>
      )}
      <div className="col-start-2 row-start-1">
        <JournalFilterPanel
          {...fields}
          categories={categories}
          count={chips.length}
          disabled={!reset}
        />
      </div>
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
    </div>
  )
}

function JournalFilterPanel({
  count,
  disabled,
  categories,
  ...fields
}: Omit<Props, 'reset' | 'download'> & { count: number; disabled: boolean }) {
  const t = useTranslations('financePreview')
  const [draft, setDraft] = useState<Filters>()
  const [mobile, setMobile] = useState(false)
  const close = () => setDraft(undefined)
  useCloseRequest(Boolean(draft) && mobile && 'filters', close)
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
      className={mobile ? 'size-11 sm:hidden' : 'size-9 max-sm:hidden'}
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
      <div className="flex justify-end gap-2">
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
        <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] gap-4 p-4">
          <PopoverTitle>{t('filters')}</PopoverTitle>
          {form}
        </PopoverContent>
      </Popover>
    </>
  )
}
