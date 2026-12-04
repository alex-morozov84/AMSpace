'use client'

import { useTranslations } from 'next-intl'
import { SERVED_LOCALES } from '@amcore/shared'

import { useCurrentUser } from '@/entities/user'
import { LocaleSelector } from '@/shared/ui/locale-selector'

import { useLocaleChange } from '../model/use-locale-change'
import { usePersistLocale } from '../model/use-persist-locale'

import { LocaleMenu } from './LocaleMenu'

/** Admitted product pages also persist the preference; URL navigation never waits for it. */
export function LocaleSwitcher({
  className,
  variant,
}: {
  className?: string
  variant?: 'settings'
}) {
  const t = useTranslations('locale')
  const { data } = useCurrentUser()
  const persistLocale = usePersistLocale()
  const { value, pending, change } = useLocaleChange((locale) => {
    if (data?.user && data.contextSession) persistLocale(locale, data.contextSession)
  })
  // A build that serves one locale has nothing to choose; hooks above stay unconditional.
  if (SERVED_LOCALES.length < 2) return null
  const items = SERVED_LOCALES.map((locale) => ({ value: locale, label: t(locale) }))
  if (variant === 'settings') {
    return (
      <LocaleMenu
        label={t('label')}
        items={items}
        value={value}
        pending={pending}
        onChange={change}
      />
    )
  }
  return (
    <div className={className}>
      <LocaleSelector
        label={t('label')}
        items={items}
        value={value}
        pending={pending}
        onChange={change}
      />
    </div>
  )
}
