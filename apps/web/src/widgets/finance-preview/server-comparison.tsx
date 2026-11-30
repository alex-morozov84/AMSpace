import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceOperationList } from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Disclosure } from '@/shared/ui/disclosure'
import { Skeleton } from '@/shared/ui/skeleton'

import { loadComparison } from './balances-api'
import { FieldSelect } from './controls'
import { JournalTable } from './journal'
import { asJournalRow, financeKey, listOperations } from './journal-api'
import { type Account, momentLabel, type Operation, type Point } from './model'

const zero = BigInt(0)
const kopecksPerRuble = BigInt(100)

function exactMoney(value: bigint, locale: string) {
  const cents = Number((value < zero ? -value : value) % kopecksPerRuble)
  const whole = value / kopecksPerRuble
  const amount = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  })
  const fraction = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false })
  return amount
    .formatToParts(value < zero && whole === zero ? -0 : whole)
    .map((part) => (part.type === 'fraction' ? fraction.format(cents) : part.value))
    .join('')
}

type Props = { owner: QueryOwner; accounts: Account[]; edit: (row: Operation) => void }

export function ServerComparison({ owner, points, accounts, edit }: Props & { points: Point[] }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const first = points.find((point) => point.id === start) ?? points.at(-2)
  const last = points.find((point) => point.id === end) ?? points.at(-1)
  const options = points.map((point) => ({ value: point.id, label: momentLabel(point.at, locale) }))
  const valid = first?.instant && last?.instant && first.instant < last.instant
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{t('compare')}</h2>
      {points.length < 2 ? (
        <p>{t('needPoints')}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <FieldSelect
              label={t('initial')}
              items={options}
              value={first?.id ?? ''}
              change={setStart}
            />
            <FieldSelect
              label={t('final')}
              items={options}
              value={last?.id ?? ''}
              change={setEnd}
            />
          </div>
          {valid ? (
            <ComparisonResult
              key={first.id + ':' + last.id}
              owner={owner}
              accounts={accounts}
              edit={edit}
              start={first.id}
              end={last.id}
              after={first.instant!}
              through={last.instant!}
            />
          ) : (
            <p role="status">{t('order')}</p>
          )}
        </>
      )}
    </Card>
  )
}

function ComparisonResult({
  owner,
  accounts,
  edit,
  start,
  end,
  after,
  through,
}: Props & {
  start: string
  end: string
  after: string
  through: string
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [expanded, setExpanded] = useState(false)
  const key = [...financeKey(owner), 'comparison', start, end, after, through] as const
  const summary = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => loadComparison(owner, start, end, signal),
    retry: false,
  })
  const operations = useInfiniteQuery({
    queryKey: [...key, 'operations'],
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) =>
      listOperations(owner, pageParam, signal, { after, through }),
    getNextPageParam: (last) => last.next,
    enabled: expanded && Boolean(summary.data) && !summary.isError,
    retry: false,
  })
  if (summary.isError) return <ApiErrorAlert error={summary.error} />
  if (!summary.data) return <Skeleton className="h-20 w-full" />
  const result = summary.data
  const income = BigInt(result.incomeMinor)
  const expense = BigInt(result.expenseMinor)
  return (
    <>
      <dl className="grid gap-2 sm:grid-cols-3">
        {(
          [
            ['change', BigInt(result.changeMinor)],
            ['net', income - expense],
            ['difference', BigInt(result.differenceMinor)],
          ] as const
        ).map(([label, amount]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd
              className={
                label === 'difference' && amount !== zero
                  ? 'font-semibold text-danger'
                  : 'font-semibold'
              }
            >
              {exactMoney(amount, locale)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {t('incomes')} {exactMoney(income, locale)} / {t('expenses')} {exactMoney(expense, locale)}
      </p>
      {result.accountsChanged && <p className="text-sm text-warning">{t('changedAccounts')}</p>}
      <Disclosure
        label={t('between') + ' / ' + result.operationCount}
        onToggle={(event) => setExpanded(event.currentTarget.open)}
      >
        {operations.isError && <ApiErrorAlert error={operations.error} />}
        {expanded && operations.isPending && <Skeleton className="h-16 w-full" />}
        {!operations.isError && operations.data && (
          <JournalTable
            rows={operations.data.pages.flatMap(({ items }) => items.map(asJournalRow))}
            accounts={accounts}
            trips={[]}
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
