import { useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'

export function Specifications({ coin }: { coin: CoinView }) {
  const t = useTranslations('coins')
  const rows: Array<[string, string | undefined]> = [
    [t('metal'), coin.metal],
    [t('mint'), coin.mint],
    [t('massLabel'), coin.weight && t('grams', { value: coin.weight })],
    [t('diameterLabel'), coin.diameter && t('millimeters', { value: coin.diameter })],
    [t('edge'), coin.edgeType],
  ]
  return <FactSection heading={t('specifications')} rows={rows} />
}

export function Specimen({ coin }: { coin: CoinView }) {
  const t = useTranslations('coins')
  return (
    <FactSection
      heading={t('collectionDetails')}
      rows={[
        [t('condition'), coin.condition],
        [t('source'), coin.source],
      ]}
    />
  )
}

function FactSection({
  heading,
  rows,
}: {
  heading: string
  rows: Array<[string, string | undefined]>
}) {
  const populated = rows.filter(([, value]) => value?.trim())
  if (!populated.length) return null
  return (
    <section className="border-t py-4">
      <h3 className="mb-3 font-semibold">{heading}</h3>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {populated.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
