import { useTranslations } from 'next-intl'

import { Button } from '@/shared/ui/button'

export function TripListHeader({ create }: { create?: () => void }) {
  const t = useTranslations('financePreview')

  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{t('trips')}</h2>
      <Button className="finance-preview-action" disabled={!create} onClick={create}>
        {t('newTrip')}
      </Button>
    </div>
  )
}
