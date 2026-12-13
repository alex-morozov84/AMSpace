import { type ComponentProps, type ReactNode, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { PencilIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Disclosure } from '@/shared/ui/disclosure'

import { AccountGroups, pointAccounts } from './account-groups'
import { AccountIcon } from './account-summary'
import { BalanceChart } from './balance-chart'
import { AccountsEditor, SnapshotEditor } from './balance-editor'
import { FieldSelect } from './controls'
import { exactMoney } from './exact-money'
import { JournalTable } from './journal'
import {
  type Account,
  type AccountGroup,
  balanceTotal,
  currentMoment,
  momentLabel,
  money,
  type Point,
  totals,
} from './model'
import { includedTotal, partial } from './reconciliation'

type Props = Omit<ComponentProps<typeof JournalTable>, 'group'> & {
  points: Point[]
  savePoint: (point: Point) => void | Promise<void>
  saveAccount?: (account: Account) => void | Promise<void>
  groups?: AccountGroup[]
  saveGroup?: (group: AccountGroup) => Promise<void>
  owner?: QueryOwner
  comparison?: (add: ReactNode) => ReactNode
  initialAt?: string
}

export function BalancePanel({
  points,
  rows,
  accounts,
  trips,
  edit,
  savePoint,
  saveAccount,
  groups = [],
  saveGroup,
  comparison,
  owner,
  initialAt,
}: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [editing, setEditing] = useState<Point | 'new'>()
  const [managing, setManaging] = useState(false)
  const hasActiveAccounts = accounts.some((account) => !account.archived)
  const sorted = [...points].sort((a, b) => a.at.localeCompare(b.at))
  return (
    <div className="space-y-4">
      {comparison?.(
        <Button
          className="max-sm:h-11"
          onClick={() => setEditing('new')}
          disabled={!hasActiveAccounts}
        >
          {t('newSnapshot')}
        </Button>
      )}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t('history')}</h2>
          <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {saveAccount && (
              <Button variant="outline" className="max-sm:h-11" onClick={() => setManaging(true)}>
                {t('manage')}
              </Button>
            )}
            {!owner && (
              <Button
                className="max-sm:h-11"
                onClick={() => setEditing('new')}
                disabled={!hasActiveAccounts}
              >
                {t('newSnapshot')}
              </Button>
            )}
          </div>
        </div>
        {!hasActiveAccounts && (
          <p className="text-sm text-muted-foreground">{t('noActiveAccounts')}</p>
        )}
        <div className="grid min-w-0 divide-y">
          {[...sorted].reverse().map((point) => (
            <div key={point.id} className="relative min-w-0 py-1">
              <Disclosure
                animated
                className="min-w-0 [&>summary]:min-h-11 [&>summary]:ps-2 [&>summary]:pe-14"
                contentClassName="mx-1 mb-1 mt-1"
                label={
                  <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    {momentLabel(point.at, locale)}
                    <strong className="text-foreground tabular-nums">
                      {exactMoney(includedTotal(accounts, point.balances), locale)}
                    </strong>
                  </span>
                }
              >
                {owner && partial(accounts, point.balances) && (
                  <p className="mb-2 text-xs text-muted-foreground">{t('reconcile.partial')}</p>
                )}
                <AccountGroups
                  accounts={pointAccounts(
                    accounts.filter(({ id }) => Object.hasOwn(point.balances, id)),
                    point,
                    groups
                  )}
                  groups={groups}
                  expand
                  balances={point.balances}
                  renderAccount={(account) => (
                    <div
                      key={account.id}
                      className="flex min-h-14 min-w-0 items-center gap-3 px-3 py-2 text-sm"
                    >
                      <AccountIcon type={account.accountType} />
                      <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                        {account.name}
                        {account.includeInTotal === false && (
                          <span className="block text-xs text-muted-foreground">
                            {t('reconcile.excluded')}
                          </span>
                        )}
                      </span>
                      <span className="max-w-[48%] text-end font-semibold wrap-anywhere tabular-nums">
                        {money(point.balances[account.id]!, locale)}
                      </span>
                    </div>
                  )}
                />
              </Disclosure>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="absolute end-1 top-1 size-11"
                aria-label={t('editSnapshot')}
                title={t('editSnapshot')}
                onClick={() => setEditing(point)}
              >
                <PencilIcon aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      </Card>
      {!owner && sorted.length > 1 && <BalanceTrend points={sorted} />}
      {!owner && (
        <Compare points={sorted} rows={rows} accounts={accounts} trips={trips} edit={edit} />
      )}
      {editing && (
        <SnapshotEditor
          owner={owner}
          point={editing === 'new' ? undefined : editing}
          initialAt={initialAt}
          points={points}
          accounts={accounts}
          groups={groups}
          close={() => setEditing(undefined)}
          save={async (point) => {
            await savePoint(point)
            setEditing(undefined)
          }}
        />
      )}
      {managing && saveAccount && (
        <AccountsEditor
          accounts={accounts}
          groups={groups}
          saveGroup={saveGroup}
          save={saveAccount}
          close={() => setManaging(false)}
        />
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

function BalanceTrend({ points }: { points: Point[] }) {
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
          {shown.length > 1 && (
            <BalanceChart points={shown} active={point.id} locale={locale} select={setActive} />
          )}
          <p className="text-sm tabular-nums">
            <strong>{money(balanceTotal(point), locale)}</strong>
            <span className="ms-2 text-muted-foreground">{momentLabel(point.at, locale)}</span>
          </p>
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
          <Disclosure animated label={t('between') + ' / ' + selectedRows.length}>
            <JournalTable rows={selectedRows} accounts={accounts} trips={trips} edit={edit} group />
          </Disclosure>
        </>
      ) : (
        <p role="status">{t('order')}</p>
      )}
    </Card>
  )
}
