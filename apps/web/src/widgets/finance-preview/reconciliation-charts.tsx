import { useLocale, useTranslations } from 'next-intl'
import { useQuery } from '@tanstack/react-query'
import { ArrowRightIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { BalanceChart } from './balance-chart'
import { FieldSelect } from './controls'
import { financeKey, loadMonthlyReport } from './journal-api'
import {
  type Account,
  type AccountGroup,
  balanceTotal,
  momentLabel,
  money,
  type Point,
} from './model'
import type { ReportBounds } from './reconciliation'
import { reportRange } from './report-controls'
import { MonthlyReport } from './reports'

export function AccountScope({
  groups,
  accounts,
  scope,
  change,
}: {
  groups: AccountGroup[]
  accounts: Account[]
  scope: string
  change: (v: string) => void
}) {
  const t = useTranslations('financePreview')
  const items = [
    { value: 'all', label: t('reconcile.all') },
    ...groups.flatMap((g) => {
      const members = accounts.filter((a) => (a.groupId ?? '') === g.id)
      if (!members.length) return []
      return [
        { value: 'g-' + g.id, label: g.name },
        ...members.map((a) => ({
          value: a.id,
          label: a.name.startsWith(g.name + ' / ') ? a.name : g.name + ' / ' + a.name,
        })),
      ]
    }),
  ]
  return <FieldSelect compact label={t('account')} items={items} value={scope} change={change} />
}
export function BalanceLine({
  points,
  accounts,
  scope,
  start,
  end,
  pending,
  choose,
}: {
  points: Point[]
  accounts: Account[]
  scope: string
  start: string
  end: string
  pending?: string
  choose: (id: string) => void
}) {
  const locale = useLocale()
  const t = useTranslations('financePreview')
  const key = scope
  const allowed = new Set(accounts.filter((a) => a.includeInTotal !== false).map((a) => a.id))
  const missing = new Set<string>()
  const shown = points.map((point) => {
    const rows = Object.entries(point.balances).filter(([id]) =>
      key === 'all'
        ? allowed.has(id)
        : key.startsWith('g-')
          ? 'g-' + (point.accountGroups?.[id] ?? '') === key
          : id === key
    )
    if (!rows.length && key !== 'all') missing.add(point.id)
    return { ...point, balances: Object.fromEntries(rows) }
  })
  const selected = shown.find((p) => p.id === (pending ?? end))
  return (
    <div className="grid gap-4">
      {(pending || key !== 'all') && selected && !missing.has(selected.id) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm" role="status">
          <span className="text-muted-foreground">
            {t('reconcile.point', { date: momentLabel(selected.at, locale) })}
          </span>
          <strong className="tabular-nums">{money(balanceTotal(selected), locale)}</strong>
        </div>
      )}
      {missing.size === shown.length ? (
        <p className="text-sm text-muted-foreground">{t('reconcile.empty')}</p>
      ) : (
        <BalanceChart
          points={shown}
          active={pending ?? end}
          start={pending ?? start}
          select={choose}
          locale={locale}
          missing={missing}
        />
      )}
      <p className="text-xs text-muted-foreground" role="status">
        {pending
          ? t('reconcile.pickEnd')
          : t(key === 'all' ? 'reconcile.pick' : 'reconcile.lineOnly')}
      </p>
    </div>
  )
}

export function MonthlyFlow({
  owner,
  bounds,
  details,
}: {
  owner: QueryOwner
  bounds: ReportBounds
  details: (range: ReportBounds) => void
}) {
  const t = useTranslations('financePreview.reconcile')
  const search = { ...bounds, reconciliation: 'true' as const }
  const report = useQuery({
    queryKey: [...financeKey(owner), 'operations', 'monthly', search],
    queryFn: ({ signal }) => loadMonthlyReport(owner, search, signal),
  })
  if (report.isError) return <ApiErrorAlert error={report.error} />
  if (!report.data) return <Skeleton className="h-52" />
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <MonthlyReport
        chartOnly
        filters={reportRange(bounds)}
        aggregate={report.data.months}
        rows={[]}
        accounts={[]}
        trips={[]}
        edit={() => undefined}
      />
      <div className="flex justify-end">
        <Button variant="ghost" className="min-h-11" onClick={() => details(bounds)}>
          {t('more')} <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
