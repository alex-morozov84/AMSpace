import { useTranslations } from 'next-intl'
import type { CoinArchiveView } from '@amcore/shared'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
export type Place = CoinArchiveView['places'][number]
export function Choice({
  label,
  icon,
  wrapLabel,
  value,
  options,
  change,
}: {
  label: string
  icon?: React.ReactNode
  wrapLabel?: boolean
  value: string
  options: [string, string][]
  change: (v: string) => void
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v !== null) change(v)
      }}
    >
      <SelectTrigger aria-label={label} className="h-11 w-full min-w-0 bg-card">
        {icon}
        <SelectValue className={wrapLabel ? 'whitespace-normal text-start' : 'truncate'}>
          {options.find((o) => o[0] === value)?.[1] ?? label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map(([k, v]) => (
          <SelectItem key={k} value={k}>
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
export function PlaceChoice({
  places,
  value,
  change,
  all = false,
  recorded,
}: {
  places: Place[]
  value: string | null
  change: (id: string | null) => void
  all?: boolean
  recorded?: { placeId: string | null; path: string[] }
}) {
  const t = useTranslations('coins')
  const entries = places.map((p): [string, string] => [
    p.id,
    recorded?.placeId === p.id ? recorded.path.join(' / ') : placePath(places, p.id),
  ])
  if (all) entries.unshift(['all', t('all')])
  return (
    <Choice
      label={t('place')}
      value={value ?? 'none'}
      change={(v) => change(v === 'none' ? null : v)}
      options={[['none', t('none')], ...entries]}
    />
  )
}
export function placePath(places: Place[], id: string | null) {
  const path = []
  let p = places.find((x) => x.id === id)
  while (p) {
    path.unshift(p.name)
    const parent = p.parentId
    p = places.find((x) => x.id === parent)
  }
  return path.join(' / ')
}
export function Membership({
  value,
  change,
}: {
  value: boolean | null
  change: (v: boolean | null) => void
}) {
  const t = useTranslations('coins')
  return (
    <Choice
      label={t('membership')}
      value={String(value)}
      change={(v) => change(v === 'null' ? null : v === 'true')}
      options={[
        ['null', t('unknown')],
        ['true', t('original')],
        ['false', t('later')],
      ]}
    />
  )
}
