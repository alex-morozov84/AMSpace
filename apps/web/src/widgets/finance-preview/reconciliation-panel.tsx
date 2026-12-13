import { type ReactNode, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { AccountDirectory } from '@amcore/shared'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { FilterButtons } from '@/shared/ui/filter-buttons'

import { BalanceEstimate } from './balance-estimate'
import { FieldSelect } from './controls'
import { type Account, type AccountGroup, momentLabel, type Operation, type Point } from './model'
import { presetStart, type ReportBounds } from './reconciliation'
import { BalanceLine, MonthlyFlow } from './reconciliation-charts'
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

function PeriodReview({ points, groups, accounts, owner, details, edit }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [mode, setMode] = useState('line')
  const [preset, setPreset] = useState('last')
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
    <>
      <Card className="min-w-0 gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
        {mode === 'line' ? (
          <BalanceLine
            accounts={accounts}
            groups={groups}
            points={selected}
            start={start.id}
            end={end.id}
            pending={pending}
            choose={choose}
          />
        ) : (
          <MonthlyFlow owner={owner} bounds={bounds} details={details} />
        )}
        <div className="grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-2">
          <FieldSelect
            label={t('initial')}
            value={start.id}
            change={(v) => range(v, end.id)}
            items={options.filter((o) => o.value !== end.id)}
          />
          <FieldSelect
            label={t('final')}
            value={end.id}
            change={(v) => range(start.id, v)}
            items={options.filter((o) => o.value !== start.id)}
          />
        </div>
        {pending && (
          <Button variant="outline" onClick={() => setPending(undefined)}>
            {t('cancel')}
          </Button>
        )}
        <ComparisonResult
          key={start.id + end.id}
          owner={owner}
          accounts={accounts}
          points={selected}
          edit={edit}
        />
      </Card>
    </>
  )
}
