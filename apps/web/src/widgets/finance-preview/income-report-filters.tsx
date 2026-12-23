import { type ReactNode, useId } from 'react'
import { useTranslations } from 'next-intl'

import { Checkbox } from '@/shared/ui/checkbox'
import { Label } from '@/shared/ui/label'
import { Skeleton } from '@/shared/ui/skeleton'

import { RangeField } from './date-fields'
import { FinanceResetButton } from './journal-toolbar'
import { incomeReportDays, ReportBoundaryTimes } from './report-boundary-times'
import { incomeReportDateRange } from './report-period'
import type { useIncomeReport } from './use-income-report'

export function IncomeReportFilters({
  state,
  flow,
  accountScopeVisibility,
  incomeSelection,
}: {
  state: ReturnType<typeof useIncomeReport>
  flow?: boolean
  accountScopeVisibility: 'pending' | 'available' | 'hidden'
  incomeSelection: ReactNode
}) {
  const t = useTranslations('financePreview.incomeReport')
  const dates = incomeReportDays(state.period)
  const accountScopeId = useId()
  const scopeChanged = !(flow ? state.scopeIsDefault : state.isDefault)
  const reset = flow ? state.resetScope : state.reset
  const range = (
    <RangeField
      triggerClassName="h-11"
      value={dates}
      apply={({ from, to }) => {
        if (from && to) state.setPeriod(incomeReportDateRange({ from, to }))
      }}
    />
  )
  const accountCheckbox =
    accountScopeVisibility === 'available' ? (
      <Label htmlFor={accountScopeId} className="min-h-11 min-w-0 cursor-pointer py-2 leading-snug">
        <Checkbox
          id={accountScopeId}
          className="shrink-0"
          checked={state.accountScope === 'reconciliation'}
          onCheckedChange={(checked) => state.setAccountScope(checked ? 'reconciliation' : 'all')}
        />
        <span className="min-w-0 wrap-anywhere">{t('reconciliationOnly')}</span>
      </Label>
    ) : accountScopeVisibility === 'pending' ? (
      <div aria-hidden="true" className="flex min-h-11 min-w-0 items-center gap-2">
        <Skeleton className="size-4 shrink-0" />
        <Skeleton className="h-4 w-44 max-w-full" />
      </div>
    ) : null

  return (
    <div
      className={
        flow
          ? 'grid items-start gap-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]'
          : 'grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,16rem)_minmax(0,18rem)_minmax(0,1fr)]'
      }
    >
      <div>
        {range}
        <ReportBoundaryTimes period={state.period} />
      </div>
      {!flow && incomeSelection}
      {(accountCheckbox || scopeChanged) && (
        <div
          className={
            'flex min-w-0 items-center gap-3' +
            (flow ? ' sm:mt-5' : ' sm:col-span-2 lg:col-span-1 lg:mt-5')
          }
        >
          {accountCheckbox}
          {scopeChanged && <FinanceResetButton reset={reset} className="shrink-0" />}
        </div>
      )}
    </div>
  )
}
