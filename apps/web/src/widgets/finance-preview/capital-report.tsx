import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { type AccountDirectory, includesFreeMoney, type ManagedAccount } from '@amcore/shared'

import { cn } from '@/shared/lib/utils'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Disclosure } from '@/shared/ui/disclosure'
import { Skeleton } from '@/shared/ui/skeleton'
import { useInstantText } from '@/shared/ui/timestamp'

import { exactMoney } from './exact-money'
import { journalCard } from './operations-layout'

const metricKeys = ['capital', 'freeMoney'] as const
const metricLayout = 'grid min-w-0 grid-cols-2 gap-3'

type BalanceItem = { id: string; name: string; amount?: number }
type Metric = { accounts: BalanceItem[]; amount: bigint | undefined; incomplete: boolean }

function summarize(accounts: ManagedAccount[], balances: ReadonlyMap<string, number>): Metric {
  const available = accounts
    .filter(({ id, archived }) => !archived || balances.has(id))
    .map(({ id, name }) => ({ id, name, amount: balances.get(id) }))
  return {
    accounts: available,
    amount:
      !available.length || available.some(({ amount }) => amount !== undefined)
        ? available.reduce((sum, { amount }) => sum + BigInt(amount ?? 0), BigInt(0))
        : undefined,
    incomplete: available.some(({ amount }) => amount === undefined),
  }
}

export function CapitalReportSkeleton() {
  const t = useTranslations('financePreview.capitalReport')
  return (
    <Card className={journalCard} aria-busy="true">
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <div aria-hidden="true" className="space-y-3">
        <Skeleton className="h-6 w-40" />
        <div className={metricLayout}>
          <Skeleton className="h-12 w-28 max-w-full" />
          <Skeleton className="h-12 w-32 max-w-full" />
        </div>
        <Skeleton className="h-6 w-28" />
      </div>
    </Card>
  )
}

export function CapitalReport({
  data,
  pending,
  error,
  retry,
}: {
  data?: AccountDirectory
  pending: boolean
  error: Error | null
  retry: () => void
}) {
  const t = useTranslations('financePreview.capitalReport')
  const format = useInstantText()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(interval)
  }, [])

  if (pending) return <CapitalReportSkeleton />
  const latest = data?.snapshots.findLast(({ capturedAt }) => Date.parse(capturedAt) <= now)
  return (
    <Card className={cn(journalCard, 'gap-3 sm:gap-3')} data-capital-report>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        {latest && (
          <time dateTime={latest.capturedAt} className="text-sm text-muted-foreground">
            {format(latest.capturedAt, {
              dateStyle: 'medium',
              timeZone: 'Europe/Moscow',
            })}
          </time>
        )}
      </div>
      {error && (
        <div className="space-y-2">
          <ApiErrorAlert error={error} />
          <Button type="button" variant="outline" onClick={retry}>
            {t('retry')}
          </Button>
        </div>
      )}
      {data && (latest ? <CapitalAmounts data={data} latest={latest} /> : <p>{t('noSnapshot')}</p>)}
    </Card>
  )
}

function CapitalAmounts({
  data,
  latest,
}: {
  data: AccountDirectory
  latest: AccountDirectory['snapshots'][number]
}) {
  const t = useTranslations('financePreview.capitalReport')
  const locale = useLocale()
  const included = data.accounts.filter(({ includeInTotal }) => includeInTotal !== false)
  const accounts = [
    ...included.filter(({ archived }) => !archived),
    ...included.filter(({ archived }) => archived),
  ]
  const balances = new Map(
    latest.balances.map(({ accountId, amountMinor }) => [accountId, amountMinor])
  )
  const metrics = {
    capital: summarize(accounts, balances),
    freeMoney: summarize(accounts.filter(includesFreeMoney), balances),
  }

  return (
    <>
      <dl className={metricLayout}>
        {metricKeys.map((key) => {
          const { amount, incomplete } = metrics[key]
          return (
            <div className="min-w-0 space-y-0.5" key={key}>
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd className="text-xl font-semibold wrap-anywhere tabular-nums sm:text-2xl">
                {amount === undefined ? t('missing') : exactMoney(amount, locale)}
              </dd>
              {incomplete && amount !== undefined && (
                <dd className="text-xs text-muted-foreground">{t('incomplete')}</dd>
              )}
            </div>
          )
        })}
      </dl>
      <Disclosure label={t('breakdown')} className="[&>summary]:min-h-11">
        <div className="grid gap-3 sm:grid-cols-2">
          {metricKeys.map((key) => (
            <section className="min-w-0 space-y-1" key={key}>
              <h3 className="font-medium">{t(key)}</h3>
              {metrics[key].accounts.length ? (
                <ul className="divide-y border-y">
                  {metrics[key].accounts.map(({ id, name, amount }) => (
                    <li key={id} className="flex justify-between gap-3 py-2">
                      <span className="min-w-0 wrap-anywhere">{name}</span>
                      <span className="min-w-0 text-end wrap-anywhere tabular-nums text-muted-foreground">
                        {amount === undefined ? t('missing') : exactMoney(BigInt(amount), locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">{t('noAccounts')}</p>
              )}
            </section>
          ))}
        </div>
      </Disclosure>
    </>
  )
}
