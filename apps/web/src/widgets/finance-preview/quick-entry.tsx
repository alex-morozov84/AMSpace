import { useTranslations } from 'next-intl'

import { Button } from '@/shared/ui/button'

import type { Kind } from './model'

export function FinanceQuickEntry({
  open,
  showMenu,
  notice,
}: {
  open: (kind: Kind) => void
  showMenu: () => void
  notice?: React.ReactNode
}) {
  const t = useTranslations('financePreview')

  return (
    <div className="grid min-h-[65dvh] place-items-center pt-12 sm:hidden">
      <div className="grid w-full max-w-72 gap-3">
        <Button variant="link" className="h-11" onClick={showMenu}>
          {t('journal')}
        </Button>
        <Button variant="outline" className="h-16 text-lg" onClick={() => open('income')}>
          {t('income')}
        </Button>
        {notice}
        <Button className="finance-preview-action h-16 text-lg" onClick={() => open('expense')}>
          {t('expense')}
        </Button>
      </div>
    </div>
  )
}
