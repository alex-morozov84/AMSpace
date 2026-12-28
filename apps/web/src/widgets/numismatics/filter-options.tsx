import { useTranslations } from 'next-intl'
import type { CoinFilters, CoinGalleryQuery } from '@amcore/shared'

import { type Place, placePath } from './controls'
import { FilterPicker } from './filter-picker'

export const keys = ['country', 'denomination', 'year'] as const
type Location = NonNullable<CoinGalleryQuery['locations']>[number]
export type Filter = {
  locations: Location[]
} & Record<(typeof keys)[number], string[]>
export const initial: Filter = {
  locations: [],
  country: [],
  denomination: [],
  year: [],
}
export const locationLabel = (places: Place[], p: Location) =>
  p.path?.join(' / ') || placePath(places, p.placeId)
const keyFor = (p: Location) => JSON.stringify([p.placeId, p.path])
export function FilterOptions({
  places,
  options,
  value,
  change,
}: {
  places: Place[]
  options: CoinFilters
  value: Filter
  change: (f: Filter) => void
}) {
  const t = useTranslations('coins')
  const locations: Location[] = [{ placeId: null }, ...places.map((p) => ({ placeId: p.id }))]
  const byId = new Map([...value.locations, ...locations].map((item) => [keyFor(item), item]))
  return (
    <>
      <FilterPicker
        title={t('place')}
        options={locations.map(keyFor)}
        values={value.locations.map(keyFor)}
        label={(key) => locationLabel(places, byId.get(key)!) || t('none')}
        change={(keys) => change({ ...value, locations: keys.map((k) => byId.get(k)!) })}
      />
      {keys.map((k) => (
        <FilterPicker
          key={k}
          title={t(k)}
          options={options[k]
            .slice()
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))}
          values={value[k]}
          change={(values) => change({ ...value, [k]: values })}
        />
      ))}
    </>
  )
}
