import { useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'

export function Specifications({ coin }: { coin: CoinView }) {
  const t = useTranslations('coins')
  const rows = [
    [t('denomination'), coin.denomination],
    [t('metal'), coin.metal],
    [t('massLabel'), coin.weight && t('grams', { value: coin.weight })],
    [t('diameterLabel'), coin.diameter && t('millimeters', { value: coin.diameter })],
  ].filter(([, value]) => value)
  if (!rows.length) return null
  return (
    <dl className="grid grid-cols-2 gap-4 py-4 sm:grid-cols-4">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
