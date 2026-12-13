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
import { exactMoney } from './exact-money'
import { JournalTable } from './journal'
import { asJournalRow, financeKey, listOperations } from './journal-api'
import { JournalSkeleton } from './loading'
import { type Account, momentLabel, type Operation, type Point } from './model'
import { includedTotal, partial, signed } from './reconciliation'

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
  if (summary.isError) return <ApiErrorAlert error={summary.error} />
  if (!summary.data) return <ComparisonSkeleton />
  const result = summary.data
  const income = BigInt(result.incomeMinor)
  const expense = BigInt(result.expenseMinor)
  const figures = [
    ['initial', exactMoney(includedTotal(accounts, first.balances), locale)],
    ['final', exactMoney(includedTotal(accounts, last.balances), locale)],
    ['change', signed(BigInt(result.changeMinor), locale)],
    ['incomes', exactMoney(income, locale)],
    ['expenses', exactMoney(expense, locale)],
    ['difference', signed(BigInt(result.differenceMinor), locale)],
  ] as const
  const byId = new Map(points.map((p) => [p.id, p]))
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-3">
        {figures.map(([label, amount]) => (
          <div
            className={label === 'difference' ? 'rounded-lg bg-muted px-3 py-2' : 'px-1 py-2'}
            key={label}
          >
            <dt className="text-sm text-muted-foreground">{t(label)}</dt>
            <dd className="font-semibold wrap-anywhere sm:text-lg">{amount}</dd>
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
                  <strong>{signed(BigInt(pair.differenceMinor), locale)}</strong>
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
            <JournalSkeleton count={result.operationCount} />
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
    </>
  )
}
