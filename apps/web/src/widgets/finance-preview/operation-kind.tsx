import { useTranslations } from 'next-intl'

import { Button } from '@/shared/ui/button'

import type { Kind } from './model'

const kinds = ['expense', 'income'] as const

export function OperationKind({
  kind,
  change,
  pending,
}: {
  kind: Kind
  change: (value: Kind) => void
  pending: boolean
}) {
  const t = useTranslations('financePreview')
  return (
    <div
      role="group"
      aria-label={t('type')}
      className="finance-preview me-9 grid min-w-0 grid-cols-2 gap-1 rounded-lg bg-muted p-1"
    >
      {kinds.map((value) => (
        <Button
          key={value}
          type="button"
          variant={value === kind ? 'selection' : 'ghost'}
          className="h-10 max-sm:min-h-11"
          disabled={pending}
          aria-pressed={kind === value}
          onClick={() => change(value)}
        >
          {t(value)}
        </Button>
      ))}
    </div>
  )
}
