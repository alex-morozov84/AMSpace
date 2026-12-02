import { type ComponentProps, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { DownloadIcon, SlidersHorizontalIcon, XIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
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
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <h2 className="sr-only">{t('operations')}</h2>
        <div className="min-w-0 flex-1 sm:max-w-80" inert={!reset}>
          <FilterBar {...fields} presentation="period" />
        </div>
        <div className="ms-auto flex shrink-0 gap-2 pt-5">
          <JournalFilterPanel
            {...fields}
            categories={categories}
            count={chips.length}
            disabled={!reset}
          />
          <Button
            size="icon"
            variant="outline"
            aria-label={t('downloadOperations')}
            title={t('downloadOperations')}
            disabled={!download}
            onClick={download}
            className="max-sm:size-11"
          >
            <DownloadIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
      {(chips.length > 0 || value.period !== 'today') && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map(({ label, remove }, index) => (
            <Button
              key={index}
              size="sm"
              variant="selection-soft"
              onClick={remove}
              aria-label={t('removeFilter', { label })}
            >
              <span className="max-w-40 truncate">{label}</span>
              <XIcon aria-hidden="true" />
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={reset}>
            {t('clearFilters')}
          </Button>
        </div>
      )}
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
      className={mobile ? 'size-11 sm:hidden' : 'max-sm:hidden'}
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
        <Button variant="outline" onClick={close}>
          {t('cancel')}
        </Button>
        <Button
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
      <Dialog open={Boolean(draft) && mobile} onOpenChange={(open) => openChange(open, true)}>
        <DialogTrigger render={trigger(true)} />
        <DialogContent
          closeLabel={t('close')}
          className="top-auto right-0 bottom-0 left-0 max-h-[85dvh] w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-b-none pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <DialogTitle>{t('filters')}</DialogTitle>
          {form}
        </DialogContent>
      </Dialog>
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
