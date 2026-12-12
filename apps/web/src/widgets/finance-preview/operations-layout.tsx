import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { PlusIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

export const journalCard =
  'gap-4 p-4 sm:gap-6 sm:p-6 max-sm:has-[>[data-journal-surface]:last-child]:overflow-clip max-sm:has-[>[data-journal-surface]:last-child]:pb-0 max-sm:[&>[data-journal-surface]:last-child]:border-b-0'

type Props = {
  metrics: ReactNode
  toolbar: ReactNode
  add?: () => void
  children: ReactNode
}

export function OperationsLayout({ metrics, toolbar, add, children }: Props) {
  const t = useTranslations('financePreview')
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {metrics}
      <Card
        className={
          journalCard +
          ' lg:contents lg:[&>[data-journal-surface]]:shadow-sm lg:[&_tr>:first-child]:ps-5 lg:[&_tr>:last-child]:pe-4'
        }
      >
        <div className="lg:order-first lg:flex lg:items-start lg:gap-4">
          {toolbar}
          <Button
            type="button"
            aria-label={t('addOperation')}
            disabled={!add}
            onClick={add}
            className="ms-auto hidden h-9 px-4 lg:inline-flex"
          >
            <PlusIcon aria-hidden="true" />
            {t('add')}
          </Button>
        </div>
        {children}
      </Card>
    </div>
  )
}
