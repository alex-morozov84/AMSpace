import { useTranslations } from 'next-intl'
import {
  BriefcaseIcon,
  ChartNoAxesColumnIcon,
  ListIcon,
  PlusIcon,
  ScaleIcon,
  WalletIcon,
} from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { TabsList, TabsTrigger } from '@/shared/ui/tabs'

import { accountTabs, type FinancePanel, tabs } from './panels'

const icons = {
  operations: ListIcon,
  trips: BriefcaseIcon,
  reports: ChartNoAxesColumnIcon,
  balance: ScaleIcon,
  accounts: WalletIcon,
}

export function FinanceNavigation({
  add,
  panel,
  live,
}: {
  live?: boolean
  add?: () => void
  panel: FinancePanel
}) {
  const t = useTranslations('financePreview')

  if (panel === 'catalogPrototype') return null

  return (
    <>
      <TabsList
        aria-label={t('title')}
        className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:h-[calc(3.75rem+env(safe-area-inset-bottom))] max-sm:items-start max-sm:rounded-none max-sm:border-t max-sm:bg-background max-sm:px-3 max-sm:pt-1.5"
      >
        {(live ? accountTabs : tabs).map((value) => {
          const Icon = icons[value]
          return (
            <TabsTrigger
              key={value}
              value={value}
              disabled={!add}
              className="max-sm:grid max-sm:h-12 max-sm:place-items-center"
            >
              <Icon aria-hidden="true" className="size-5 sm:hidden" />
              <span className="max-sm:sr-only">{t(value)}</span>
            </TabsTrigger>
          )
        })}
      </TabsList>
      {panel !== 'accounts' && !(live && (panel === 'balance' || panel === 'reports')) && (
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
      )}
    </>
  )
}
