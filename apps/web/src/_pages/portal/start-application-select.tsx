'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import type { PortalApp } from '@amcore/shared'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { toast } from '@/shared/ui/toast'

export function StartApplicationSelect({
  value,
  apps,
  saveAction,
}: {
  value: PortalApp | 'list'
  apps: PortalApp[]
  saveAction: (choice: string) => Promise<boolean>
}) {
  const t = useTranslations('portal')
  const [pending, startTransition] = useTransition()
  const [failed, setFailed] = useState(false)
  const items = [
    { value: 'list', label: t('applicationList') },
    ...apps.map((app) => ({ value: app, label: t(app) })),
  ]

  return (
    <section className="grid gap-3 rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('startApplication')}</h2>
        <Select
          items={items}
          value={value}
          disabled={pending}
          onValueChange={(next) => {
            if (!next || next === value) return
            startTransition(async () => {
              setFailed(false)
              const saved = await saveAction(next).catch(() => false)
              setFailed(!saved)
              if (saved) toast.add({ type: 'success', title: t('startApplicationSaved') })
            })
          }}
        >
          <SelectTrigger aria-label={t('startApplication')} className="h-11 min-w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">{t('startApplicationHint')}</p>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('startApplicationError')}
        </p>
      )}
    </section>
  )
}
