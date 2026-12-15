import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { AccountDirectory } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Skeleton } from '@/shared/ui/skeleton'

import { exactMoney } from './exact-money'
import { financeKey, loadOperationTotals, moscowMinute } from './journal-api'
import { type Account, momentLabel, type Point } from './model'
import { includedTotal, partial, signed } from './reconciliation'

function useActivity(owner: QueryOwner, after: string, through?: string) {
  return useQuery({
    queryKey: [...financeKey(owner), 'comparison', 'activity', after, through ?? 'now'],
    queryFn: ({ signal }) =>
      loadOperationTotals(
        owner,
        { after, through: through ?? new Date().toISOString(), reconciliation: 'true' },
        signal
      ),
    refetchInterval: through ? false : 60000,
    staleTime: 0,
  })
}

export function BalanceEstimate({ owner, data }: { owner: QueryOwner; data: AccountDirectory }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const last = data.snapshots.findLast((item) => Date.parse(item.capturedAt) <= now)
  if (!last) return null
  const balances = Object.fromEntries(last.balances.map((b) => [b.accountId, b.amountMinor]))
  return (
    <Estimate
      owner={owner}
      after={last.capturedAt}
      initial={includedTotal(data.accounts, balances)}
      incomplete={partial(data.accounts, balances)}
    />
  )
}

function Estimate({
  owner,
  after,
  initial,
  incomplete,
}: {
  owner: QueryOwner
  after: string
  initial: bigint
  incomplete: boolean
}) {
  const t = useTranslations('financePreview.reconcile')
  const locale = useLocale()
  const activity = useActivity(owner, after)
  const delta = activity.data
    ? BigInt(activity.data.income) - BigInt(activity.data.expense)
    : undefined
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 tabular-nums">
      <div className="grid gap-1">
        <p className="text-sm text-muted-foreground">{t('estimate')}</p>
        {activity.isError ? (
          <ApiErrorAlert error={activity.error} />
        ) : delta === undefined ? (
          <Skeleton className="h-9 w-40" />
        ) : (
          <div className="flex flex-wrap items-baseline gap-x-3">
            <strong className="text-2xl tracking-tight sm:text-3xl">
              {exactMoney(initial + delta, locale)}
            </strong>
            <span className="text-sm text-muted-foreground">{signed(delta, locale)}</span>
          </div>
        )}
      </div>
      <div className="text-sm sm:text-end">
        <p className="text-muted-foreground">
          {t('recorded', { date: momentLabel(moscowMinute(new Date(after)), locale) })}
        </p>
        <strong>{exactMoney(initial, locale)}</strong>
        {incomplete && <p className="text-xs text-muted-foreground">{t('partial')}</p>}
      </div>
    </div>
  )
}

export function LiveDifference({
  owner,
  prior,
  through,
  accounts,
  current,
}: {
  owner: QueryOwner
  prior: Point
  through: string
  accounts: Account[]
  current: bigint
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const activity = useActivity(owner, prior.instant!, through)
  if (activity.isError) return <ApiErrorAlert error={activity.error} />
  if (!activity.data) return <Skeleton className="h-14 w-full" />
  const initial = includedTotal(accounts, prior.balances)
  const change = current - initial
  const net = BigInt(activity.data.income) - BigInt(activity.data.expense)
  return (
    <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums sm:grid-cols-4">
      {(
        [
          ['reconcile.previous', exactMoney(initial, locale)],
          ['change', signed(change, locale)],
          ['reconcile.net', signed(net, locale)],
          ['difference', signed(change - net, locale)],
        ] as const
      ).map(([key, value]) => (
        <div key={key} className="min-w-0">
          <dt className="text-muted-foreground">{t(key)}</dt>
          <dd className="text-sm font-semibold wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
