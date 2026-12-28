import { useTranslations } from 'next-intl'
import type { CoinFilters, CoinGalleryQuery } from '@amcore/shared'

import { Choice, type Place, placePath } from './controls'
import { FilterPicker } from './filter-picker'

export const keys = ['country', 'denomination', 'year'] as const
const origins = ['initial', 'later', 'unknown'] as const
type Origin = (typeof origins)[number]
type Location = NonNullable<CoinGalleryQuery['locations']>[number]
export type Filter = {
  view: 'current' | 'initial'
  locations: Location[]
  origins: Origin[]
} & Record<(typeof keys)[number], string[]>
export const initial: Filter = {
  view: 'current',
  locations: [],
  origins: [],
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
  const historic = value.view === 'initial'
  const locations: Location[] = [
    { placeId: null },
    ...(historic ? options.initial : places.map((p) => ({ placeId: p.id }))),
  ]
  const byId = new Map([...value.locations, ...locations].map((item) => [keyFor(item), item]))
  return (
    <>
      <div className="col-span-full grid gap-1.5">
        {t('locationMode')}
        <Choice
          label={t('locationMode')}
          value={value.view}
          options={[
            ['current', t('currentLocation')],
            ['initial', t('initialPlace')],
          ]}
          change={(view) => {
            if (view !== value.view)
              change({
                ...value,
                view: view === 'initial' ? 'initial' : 'current',
                locations: [],
                origins: [],
              })
          }}
        />
      </div>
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
      {!historic && (
        <div className="col-span-full">
          <FilterPicker<Origin>
            title={t('membership')}
            options={[...origins]}
            values={value.origins}
            label={(k) => t(k === 'initial' ? 'original' : k)}
            change={(origins) => change({ ...value, origins })}
          />
        </div>
      )}
    </>
  )
}
