import { useTranslations } from 'next-intl'
import { BriefcaseIcon, ChartNoAxesColumnIcon, ListIcon, PlusIcon, ScaleIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { TabsList, TabsTrigger } from '@/shared/ui/tabs'

const tabs = [
  ['operations', ListIcon],
  ['trips', BriefcaseIcon],
  ['reports', ChartNoAxesColumnIcon],
  ['balance', ScaleIcon],
] as const

export type FinancePanel = (typeof tabs)[number][0] | 'catalogPrototype'

export function isFinancePanel(value: unknown): value is FinancePanel {
  return value === 'catalogPrototype' || tabs.some(([panel]) => panel === value)
}

export function FinanceNavigation({ add, panel }: { add?: () => void; panel: FinancePanel }) {
  const t = useTranslations('financePreview')

  if (panel === 'catalogPrototype') return null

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
        className={cn(
          'fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-2xl shadow-lg sm:right-8 sm:bottom-24 sm:h-12 sm:w-auto sm:px-4',
          panel === 'operations' && 'lg:hidden'
        )}
        size="icon"
        type="button"
        aria-label={t('addOperation')}
        disabled={!add}
        onClick={add}
      >
        <PlusIcon aria-hidden="true" className="size-6" />
        <span className="hidden sm:inline">{t('add')}</span>
      </Button>
    </>
  )
}
