import { type ComponentProps, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Disclosure } from '@/shared/ui/disclosure'

import { AccountsEditor, SnapshotEditor } from './balance-editor'
import { FieldSelect } from './controls'
import { JournalTable } from './journal'
import {
  type Account,
  balanceTotal,
  currentMoment,
  momentLabel,
  money,
  type Point,
  totals,
} from './model'

type Props = Omit<ComponentProps<typeof JournalTable>, 'group'> & {
  points: Point[]
  savePoint: (point: Point) => void
  saveAccount: (account: Account) => void
}

export function BalancePanel({
  points,
  rows,
  accounts,
  trips,
  edit,
  savePoint,
  saveAccount,
}: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [editing, setEditing] = useState<Point | 'new'>()
  const [managing, setManaging] = useState(false)
  const sorted = [...points].sort((a, b) => a.at.localeCompare(b.at))
  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t('history')}</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setManaging(true)}>
              {t('manage')}
            </Button>
            <Button className="finance-preview-action" onClick={() => setEditing('new')}>
              {t('newSnapshot')}
            </Button>
          </div>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {[...sorted].reverse().map((point) => (
            <Button
              key={point.id}
              variant="outline"
              className="justify-between"
              onClick={() => setEditing(point)}
            >
              {momentLabel(point.at, locale)}
              <strong>{money(balanceTotal(point), locale)}</strong>
            </Button>
          ))}
        </div>
      </Card>
      <BalanceTrend points={sorted} open={setEditing} />
      <Compare points={sorted} rows={rows} accounts={accounts} trips={trips} edit={edit} />
      {editing && (
        <SnapshotEditor
          point={editing === 'new' ? undefined : editing}
          points={points}
          accounts={accounts}
          close={() => setEditing(undefined)}
          save={(point) => {
            savePoint(point)
            setEditing(undefined)
          }}
        />
      )}
      {managing && (
        <AccountsEditor accounts={accounts} save={saveAccount} close={() => setManaging(false)} />
      )}
    </div>
  )
}

function change(first: Point, last: Point, locale: string) {
  const initial = balanceTotal(first)
  const difference = balanceTotal(last) - initial
  const percentage = new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'exceptZero',
    maximumFractionDigits: 1,
  })
  return (
    (difference > 0 ? '+' : '') +
    money(difference, locale) +
    (initial > 0 ? ' / ' + percentage.format(difference / initial) : '')
  )
}

function BalanceTrend({ points, open }: { points: Point[]; open: (point: Point) => void }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [period, setPeriod] = useState('all')
  const [active, setActive] = useState('')
  const today = currentMoment().slice(0, 10)
  const year = today.slice(0, 4)
  const lastYear = String(Number(year) - 1)
  const previous = points.filter((point) => point.at.startsWith(lastYear))
  const shown =
    period === 'all'
      ? points
      : period === 'previous'
        ? previous
        : points.filter((point) => point.at.startsWith(year))
  const point = shown.find((item) => item.id === active) ?? shown.at(-1)
  const actuals = shown.map(balanceTotal)
  const bottom = Math.min(...actuals)
  const span = Math.max(1, Math.max(...actuals) - bottom)
  const firstTime = Date.parse(shown[0]?.at ?? '')
  const duration = Math.max(1, Date.parse(shown.at(-1)?.at ?? '') - firstTime)
  const coords = shown.map(
    (item) =>
      [
        5 + (90 * (Date.parse(item.at) - firstTime)) / duration,
        92 - (84 * (balanceTotal(item) - bottom)) / span,
      ] as const
  )
  const lastCutoff = lastYear + today.slice(4)
  function summary(items: Point[]) {
    const first = items[0],
      last = items.at(-1)
    return first && last && first !== last ? (
      <>
        <strong>{change(first, last, locale)}</strong>
        <span className="block text-xs text-muted-foreground">
          {momentLabel(first.at, locale)} → {momentLabel(last.at, locale)}
        </span>
      </>
    ) : (
      <p className="text-sm text-muted-foreground">{t('needPoints')}</p>
    )
  }
  return (
    <Card className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('trend')}</h2>
        <FieldSelect
          label={t('period')}
          value={period}
          change={setPeriod}
          items={[
            { value: 'all', label: t('allTime') },
            { value: 'current', label: t('currentYear') },
            { value: 'previous', label: t('previousYear') },
          ]}
        />
      </div>
      {point && (
        <>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-28 w-full text-chart-1"
            aria-hidden="true"
          >
            <polyline
              points={coords.map((entry) => entry.join(',')).join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            {coords.map(([x, y], index) => (
              <circle key={shown[index]?.id} cx={x} cy={y} r="1.1" fill="currentColor" />
            ))}
          </svg>
          <div className="flex flex-wrap gap-1">
            {shown.map((item) => (
              <Button
                key={item.id}
                size="xs"
                variant={item.id === point.id ? 'selection' : 'outline'}
                aria-pressed={item.id === point.id}
                onClick={() => setActive(item.id)}
              >
                {momentLabel(item.at, locale)}
              </Button>
            ))}
          </div>
          <Button variant="outline" className="self-start" onClick={() => open(point)}>
            {money(balanceTotal(point), locale)} / {t('editSnapshot')}
          </Button>
        </>
      )}
      <div>
        <p>{t('change')}</p>
        {summary(shown)}
      </div>
      {period === 'current' && (
        <div>
          <p>{t('priorComparison')}</p>
          {summary(previous.filter((item) => item.at.slice(0, 10) <= lastCutoff))}
        </div>
      )}
    </Card>
  )
}

function Compare({
  points,
  rows,
  accounts,
  trips,
  edit,
}: Omit<Props, 'savePoint' | 'saveAccount'>) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [start, setStart] = useState('3')
  const [end, setEnd] = useState('4')
  const first = points.find((point) => point.id === start)
  const last = points.find((point) => point.id === end)
  const selectedRows =
    first && last
      ? rows
          .filter((row) => row.at > first.at && row.at <= last.at)
          .sort((a, b) => b.at.localeCompare(a.at))
      : []
  const { income, expense } = totals(selectedRows)
  const amount = first && last ? balanceTotal(last) - balanceTotal(first) : 0
  const difference = amount - income + expense
  const changed =
    first &&
    last &&
    [...new Set([...Object.keys(first.balances), ...Object.keys(last.balances)])].some(
      (key) => key in first.balances !== key in last.balances
    )
  const options = points.map((point) => ({ value: point.id, label: momentLabel(point.at, locale) }))
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{t('compare')}</h2>
      <div className="grid grid-cols-2 gap-2">
        <FieldSelect label={t('initial')} items={options} value={start} change={setStart} />
        <FieldSelect label={t('final')} items={options} value={end} change={setEnd} />
      </div>
      {first && last && first.at < last.at ? (
        <>
          <dl className="grid gap-2 sm:grid-cols-3">
            <div>
              <dt>{t('change')}</dt>
              <dd className="font-semibold">{change(first, last, locale)}</dd>
            </div>
            <div>
              <dt>{t('net')}</dt>
              <dd className="font-semibold">{money(income - expense, locale)}</dd>
            </div>
            <div>
              <dt>{t('difference')}</dt>
              <dd className={difference ? 'font-semibold text-danger' : 'font-semibold'}>
                {money(difference, locale)}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">
            {t('incomes')} {money(income, locale)} / {t('expenses')} {money(expense, locale)}
          </p>
          {changed && <p className="text-sm text-warning">{t('changedAccounts')}</p>}
          <Disclosure label={t('between') + ' / ' + selectedRows.length}>
            <JournalTable rows={selectedRows} accounts={accounts} trips={trips} edit={edit} group />
          </Disclosure>
        </>
      ) : (
        <p role="status">{t('order')}</p>
      )}
    </Card>
  )
}
