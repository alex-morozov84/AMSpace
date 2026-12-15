import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceOperationList } from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Disclosure } from '@/shared/ui/disclosure'
import { Skeleton } from '@/shared/ui/skeleton'

import { ComparisonSkeleton } from './balance-loading'
import { loadComparison } from './balances-api'
import { JournalTable } from './journal'
import { asJournalRow, financeKey, listOperations } from './journal-api'
import { JournalSkeleton } from './loading'
import { type Account, momentLabel, type Operation, type Point } from './model'
import { partial, signed } from './reconciliation'

type Props = {
  owner: QueryOwner
  accounts: Account[]
  edit: (row: Operation) => void
  points: Point[]
}

export function ComparisonResult({ owner, accounts, edit, points }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const first = points[0]!,
    last = points.at(-1)!
  const start = first.id,
    end = last.id,
    after = first.instant!,
    through = last.instant!
  const [expanded, setExpanded] = useState(false)
  const key = [...financeKey(owner), 'comparison', start, end, after, through] as const
  const summary = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => loadComparison(owner, start, end, signal),
  })
  const operations = useInfiniteQuery({
    queryKey: [...key, 'operations'],
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) =>
      listOperations(owner, pageParam, signal, { after, through, reconciliation: 'true' }),
    getNextPageParam: (last) => last.next,
    enabled: expanded && Boolean(summary.data) && !summary.isError,
  })
  if (summary.isError)
    return (
      <div className="col-span-full">
        <ApiErrorAlert error={summary.error} />
      </div>
    )
  if (!summary.data) return <ComparisonSkeleton />
  const result = summary.data
  const income = BigInt(result.incomeMinor)
  const expense = BigInt(result.expenseMinor)
  const difference = BigInt(result.differenceMinor)
  const figures = [
    [t('incomes'), income],
    [t('expenses'), -expense],
    [t('reconcile.shortChange'), BigInt(result.changeMinor)],
  ] as const
  const byId = new Map(points.map((p) => [p.id, p]))
  return (
    <>
      <div className="col-span-full rounded-xl bg-muted/60 px-3 py-3 text-center md:col-span-1 md:col-start-2 md:row-start-1">
        <p className="text-sm text-muted-foreground">{t('difference')}</p>
        <strong className="text-2xl tracking-tight wrap-anywhere tabular-nums">
          <span className={tone(difference)}>{signed(difference, locale)}</span>
        </strong>
      </div>
      <div className="col-span-full grid min-w-0 grid-cols-1 gap-3">
        <dl className="grid gap-1 border-b pb-4 text-sm tabular-nums sm:grid-cols-3">
          {figures.map(([label, amount]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-2 sm:block sm:nth-2:text-center sm:last:text-end"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold wrap-anywhere sm:text-lg">{signed(amount, locale)}</dd>
            </div>
          ))}
        </dl>
        {result.accountsChanged && (
          <p className="text-sm text-muted-foreground">{t('changedAccounts')}</p>
        )}
        {(partial(accounts, first.balances) || partial(accounts, last.balances)) && (
          <p className="text-sm text-muted-foreground">{t('reconcile.partial')}</p>
        )}
        {result.intervals && result.intervals.length > 1 && (
          <Disclosure animated label={t('reconcile.breakdown')}>
            <div className="divide-y">
              {result.intervals.map((pair) => {
                const a = byId.get(pair.start),
                  b = byId.get(pair.end)
                if (!a || !b) return null
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm tabular-nums"
                  >
                    <span>
                      {momentLabel(a.at, locale)} → {momentLabel(b.at, locale)}
                    </span>
                    <strong className={tone(BigInt(pair.differenceMinor))}>
                      {signed(BigInt(pair.differenceMinor), locale)}
                    </strong>
                  </div>
                )
              })}
            </div>
          </Disclosure>
        )}
        <Disclosure
          animated
          label={t('between') + ' / ' + result.operationCount}
          onToggle={(event) => setExpanded(event.currentTarget.open)}
        >
          {operations.isError && <ApiErrorAlert error={operations.error} />}
          {operations.isPending &&
            (result.operationCount ? (
              <JournalSkeleton count={Math.min(5, result.operationCount)} />
            ) : (
              <Skeleton className="h-[4.25rem] w-full" />
            ))}
          {!operations.isError && operations.data && (
            <JournalTable
              rows={operations.data.pages.flatMap(({ items }) => items.map(asJournalRow))}
              accounts={accounts}
              trips={[]}
              attachmentOwner={owner}
              edit={edit}
            />
          )}
          {!operations.isError && operations.hasNextPage && (
            <Button
              variant="outline"
              disabled={operations.isFetchingNextPage}
              onClick={() => void operations.fetchNextPage()}
            >
              {t('loadMoreJournal')}
            </Button>
          )}
        </Disclosure>
      </div>
    </>
  )
}

function tone(amount: bigint) {
  return amount > 0 ? 'text-success' : amount < 0 ? 'text-danger' : 'text-foreground'
}
