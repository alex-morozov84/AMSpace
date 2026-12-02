import { useTranslations } from 'next-intl'
import { BriefcaseIcon, ChartNoAxesColumnIcon, ListIcon, PlusIcon, ScaleIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { TabsList, TabsTrigger } from '@/shared/ui/tabs'

const tabs = [
  ['operations', ListIcon],
  ['trips', BriefcaseIcon],
  ['reports', ChartNoAxesColumnIcon],
  ['balance', ScaleIcon],
] as const

export type FinancePanel = (typeof tabs)[number][0]

export function isFinancePanel(value: unknown): value is FinancePanel {
  return tabs.some(([panel]) => panel === value)
}

export function FinanceNavigation({ add }: { add?: () => void }) {
  const t = useTranslations('financePreview')

  return (
    <>
      <TabsList
        aria-label={t('title')}
        className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:h-[calc(3.75rem+env(safe-area-inset-bottom))] max-sm:items-start max-sm:rounded-none max-sm:border-t max-sm:bg-background max-sm:px-3 max-sm:pt-1.5"
      >
        {tabs.map(([value, Icon]) => (
          <TabsTrigger
            key={value}
            value={value}
            disabled={!add}
            className="max-sm:grid max-sm:h-12 max-sm:place-items-center"
          >
            <Icon aria-hidden="true" className="size-5 sm:hidden" />
            <span className="max-sm:sr-only">{t(value)}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      <Button
        className="finance-preview-action fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-2xl shadow-lg sm:hidden"
        size="icon"
        type="button"
        aria-label={t('addOperation')}
        disabled={!add}
        onClick={add}
      >
        <PlusIcon aria-hidden="true" className="size-6" />
      </Button>
    </>
  )
}

export function FinanceHeader({ expense, income }: { expense?: () => void; income?: () => void }) {
  const t = useTranslations('financePreview')

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
      <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
      <div className="ms-auto flex gap-2">
        <Button className="finance-preview-action" disabled={!expense} onClick={expense}>
          {t('expense')}
        </Button>
        <Button variant="outline" disabled={!income} onClick={income}>
          {t('income')}
        </Button>
      </div>
    </header>
  )
}

export function OperationsHeader({
  reset,
  download,
}: {
  reset?: () => void
  download?: () => void
}) {
  const t = useTranslations('financePreview')

  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold max-sm:sr-only">{t('operations')}</h2>
      <div className="flex flex-wrap justify-end gap-2 max-sm:ms-auto">
        <Button variant="outline" disabled={!reset} onClick={reset}>
          {t('resetFilters')}
        </Button>
        <Button variant="outline" disabled={!download} onClick={download}>
          {t('export')}
        </Button>
      </div>
    </div>
  )
}
