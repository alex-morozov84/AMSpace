import { useSyncExternalStore } from 'react'
import { useLocale, useTranslations } from 'next-intl'

import { useCurrentUser } from '@/entities/user'
import { Button } from '@/shared/ui/button'
import { toast } from '@/shared/ui/toast'

import { type Trip, tripLabel } from './model'

import 'client-only'

const changed = 'amspace-finance-preview-trip-mode'
const fallback = new Map<string, string>()
const empty = () => ''
function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(changed, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(changed, callback)
  }
}

export function useTripMode(scope: 'preview' | 'journal' = 'preview') {
  const t = useTranslations('financePreview')
  const { data } = useCurrentUser()
  const owner = data?.user?.id
  const key =
    scope === 'preview' ? `amspace:finance-preview:trip:${owner}` : `amspace:finance:trip:${owner}`
  const activeId = useSyncExternalStore(
    subscribe,
    () => {
      if (!owner) return ''
      if (fallback.has(key)) return fallback.get(key)!
      try {
        return window.localStorage.getItem(key) ?? ''
      } catch {
        return fallback.get(key) ?? ''
      }
    },
    empty
  )
  function setActive(id: string) {
    if (!owner) return
    try {
      if (id) window.localStorage.setItem(key, id)
      else window.localStorage.removeItem(key)
      fallback.delete(key)
    } catch {
      fallback.set(key, id)
    }
    window.dispatchEvent(new Event(changed))
    toast.add({ type: 'success', title: t(id ? 'tripModeOn' : 'tripModeOff') })
  }
  return { activeId, setActive, ready: Boolean(owner) }
}

export function TripModeNotice({
  active,
  expired,
  suggested,
  change,
}: {
  active?: Trip
  expired: boolean
  suggested?: Trip
  change: (id: string) => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const trip = active ?? suggested
  if (!trip) return null
  return (
    <div className="grid gap-2 rounded-lg border border-selection/30 bg-selection/5 p-3">
      <p className="text-sm font-medium">
        {t(active ? 'activeTrip' : 'suggestedTrip', { trip: tripLabel(trip, locale) })}
      </p>
      {active && expired && <p className="text-sm text-muted-foreground">{t('tripModeExpired')}</p>}
      <Button
        variant="outline"
        className="w-full max-sm:h-11 sm:w-auto sm:justify-self-start"
        onClick={() => change(active ? '' : trip.id)}
      >
        {t(active ? 'disableTripMode' : 'enableTripMode')}
      </Button>
    </div>
  )
}
