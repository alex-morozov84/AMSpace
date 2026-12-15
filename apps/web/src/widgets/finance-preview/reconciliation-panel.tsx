import { type ReactNode, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { AccountDirectory } from '@amcore/shared'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { FilterButtons } from '@/shared/ui/filter-buttons'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/shared/ui/select'

import { BalanceEstimate } from './balance-estimate'
import { FieldSelect } from './controls'
import { exactMoney } from './exact-money'
import {
  type Account,
  type AccountGroup,
  momentLabel,
  numericDate,
  type Operation,
  type Point,
} from './model'
import { includedTotal, presetStart, type ReportBounds } from './reconciliation'
import { AccountScope, BalanceLine, MonthlyFlow } from './reconciliation-charts'
import { ComparisonResult } from './server-comparison'

type Props = {
  owner: QueryOwner
  data: AccountDirectory
  accounts: Account[]
  points: Point[]
  groups: AccountGroup[]
  add: ReactNode
  details: (range: ReportBounds) => void
  edit: (row: Operation) => void
}

export function Reconciliation(props: Props) {
  const { data, owner, points, add } = props
  const t = useTranslations('financePreview')
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-96">
          <BalanceEstimate key={data.snapshots.at(-1)?.capturedAt} data={data} owner={owner} />
        </div>
        <div className="grid max-sm:w-full">{add}</div>
      </div>
      {points.length >= 2 ? (
        <PeriodReview key={points.at(-1)?.id} {...props} />
      ) : (
        <p className="text-sm text-muted-foreground">{t('needPoints')}</p>
      )}
    </>
  )
}

function PeriodReview({ data, points, groups, accounts, owner, details, edit }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [mode, setMode] = useState('line')
  const [scope, setScope] = useState('all')
  const [preset, setPreset] = useState('12')
  const [custom, setCustom] = useState<string[]>([])
  const [pending, setPending] = useState<string>()
  const last = points.at(-1)!
  const first = points.at(-2)!
  const manual = preset === 'custom'
  const left = manual
    ? (points.find((p) => p.id === custom[0]) ?? first)
    : preset === 'last'
      ? first
      : presetStart(points, Number(preset))!
  const right = manual ? (points.find((p) => p.id === custom[1]) ?? last) : last
  const [start, end] = left.instant! < right.instant! ? [left, right] : [right, left]
  const selected = points.slice(points.indexOf(start), points.indexOf(end) + 1)
  const bounds = { after: start.instant!, through: end.instant! }
  const repeated = new Set(
    points
      .filter((p, i) => points[i - 1]?.at === p.at || points[i + 1]?.at === p.at)
      .map((p) => p.at)
  )
  const options = points.map((point) => ({
    value: point.id,
    label:
      momentLabel(point.at, locale) + (repeated.has(point.at) ? point.instant!.slice(16, 23) : ''),
  }))
  function range(a: string, b: string) {
    setPending(undefined)
    if (a === b) return
    setPreset('custom')
    setCustom([a, b])
  }
  function choose(id: string) {
    if (!pending) setPending(id)
    else range(pending, id)
  }
  function pick(next: string) {
    setPending(undefined)
    setPreset(next)
  }
  return (
    <Card className="min-w-0 gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="[&>div]:flex-nowrap [&_button]:h-11 max-sm:[&>div]:gap-2 max-sm:[&_button]:min-w-0 max-sm:[&_button]:flex-1 max-sm:[&_button]:px-1 sm:[&_button]:h-9">
          <FilterButtons
            label={t('trend')}
            value={mode}
            onChange={(v) => {
              setPending(undefined)
              setMode(v)
            }}
            options={[
              { value: 'line', label: t('reconcile.balances') },
              { value: 'bars', label: t('reconcile.flow') },
            ]}
          />
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:w-auto sm:max-w-[55%]">
          {mode === 'line' && (
            <AccountScope
              points={points}
              accounts={data.accounts}
              groups={groups}
              scope={scope}
              change={(v) => {
                setPending(undefined)
                setScope(v)
              }}
            />
          )}
          <div className={mode === 'line' ? 'min-w-0' : 'col-span-2'}>
            <FieldSelect
              compact
              label={t('period')}
              value={preset}
              change={pick}
              items={[
                { value: 'last', label: t('reconcile.latest') },
                ...[1, 3, 6, 12].map((months) => ({
                  value: String(months),
                  label: t('reconcile.months', { months }),
                })),
                { value: '0', label: t('allTime') },
                ...(custom.length ? [{ value: 'custom', label: t('range') }] : []),
              ]}
            />
          </div>
        </div>
      </div>
      {mode === 'line' ? (
        <BalanceLine
          accounts={accounts}
          scope={scope}
          points={selected}
          start={start.id}
          end={end.id}
          pending={pending}
          choose={choose}
        />
      ) : (
        <MonthlyFlow owner={owner} bounds={bounds} details={details} />
      )}
      {pending && (
        <Button variant="outline" onClick={() => setPending(undefined)}>
          {t('cancel')}
        </Button>
      )}
      <div className="grid grid-cols-2 items-center gap-x-2 gap-y-4 border-t pt-4 md:grid-cols-3">
        {[start, end].map((point, i) => {
          const other = i === 0 ? end : start
          const items = options.filter((o) => o.value !== other.id)
          return (
            <div
              key={i}
              className={i === 0 ? 'min-w-0' : 'min-w-0 text-end md:col-start-3 [&_button]:ms-auto'}
            >
              <Select
                items={items}
                value={point.id}
                onValueChange={(v) => {
                  if (v) range(v, other.id)
                }}
              >
                <SelectTrigger
                  aria-label={t(i === 0 ? 'initial' : 'final')}
                  className="h-auto min-h-11 w-full min-w-0 gap-1 px-2 py-1 text-start md:w-fit md:gap-3 md:px-3 md:py-2"
                >
                  <span className="flex flex-col text-xs sm:flex-row sm:gap-2 sm:text-sm">
                    <span>{numericDate(point.at.slice(0, 10), locale)}</span>
                    <span className="text-muted-foreground">
                      {point.at.slice(11, 16)}
                      {repeated.has(point.at) ? point.instant!.slice(16, 23) : ''}
                    </span>
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {items.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-2 text-base font-semibold wrap-anywhere tabular-nums sm:text-xl">
                {exactMoney(includedTotal(accounts, point.balances), locale)}
              </p>
            </div>
          )
        })}
        <ComparisonResult
          key={start.id + end.id}
          owner={owner}
          accounts={accounts}
          points={selected}
          edit={edit}
        />
      </div>
    </Card>
  )
}
