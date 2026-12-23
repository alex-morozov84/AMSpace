import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { PlusIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/ui/empty'

import { useIncomeReportDetail } from './income-report-detail'
import { IncomeReportFilters } from './income-report-filters'
import { IncomeReportMonths } from './income-report-months'
import { IncomeReportOperations } from './income-report-operations'
import { IncomeReportSkeleton } from './income-report-skeleton'
import { IncomeReportTotals } from './income-report-totals'
import { IncomeSelectionPicker } from './income-selection-picker'
import type { Kind } from './model'
import { journalCard } from './operations-layout'
import type { ReportBounds } from './reconciliation'
import { ReportBoundaryTimes } from './report-boundary-times'
import type { ReportAccountScope } from './report-period'
import { useIncomeReport } from './use-income-report'

function focusOperations(heading: HTMLHeadingElement | null) {
  if (!heading) return

  if (window.matchMedia('(width < 40rem)').matches) {
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start', behavior: 'instant' })
  } else {
    heading.focus()
  }
}

export function IncomeReport({
  owner,
  initialBounds,
  add,
  renderFlow,
  accountScopeVisibility,
}: {
  owner: QueryOwner
  initialBounds?: ReportBounds
  add: (kind: Kind) => void
  accountScopeVisibility: 'pending' | 'available' | 'hidden'
  renderFlow: (scope: ReportBounds & { accountScope: ReportAccountScope }) => ReactNode
}) {
  const t = useTranslations('financePreview.incomeReport')
  const common = useTranslations('financePreview')
  const state = useIncomeReport(owner, initialBounds)
  const operationsId = useId()
  const labelId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const detail = useIncomeReportDetail(state)
  const [section, setSection] = useState<'income' | 'flow'>('income')
  const flow = section === 'flow'
  const focusRequested = useRef(false)
  const { summary, report } = state
  const pending = summary.isPending
  const failed = summary.isError ? summary : undefined

  useEffect(() => {
    if (state.month && focusRequested.current) {
      focusRequested.current = false
      focusOperations(heading.current)
    }
  }, [state.month])

  function requestMonth(month: string) {
    if (state.month === month) {
      focusOperations(heading.current)
      return
    }
    focusRequested.current = true
    state.selectMonth(month)
  }

  const operations = (
    <IncomeReportOperations id={operationsId} state={state} owner={owner} heading={heading} />
  )

  return (
    <Card aria-labelledby={labelId} data-income-report className={journalCard + ' min-w-0'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={labelId} className="sr-only">
          {t(flow ? 'cashFlow' : 'title')}
        </h2>
        <div role="group" aria-label={common('reports')} className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="min-h-11"
            aria-pressed={!flow}
            variant={flow ? 'outline' : 'selection'}
            onClick={() => setSection('income')}
          >
            {t('incomes')}
          </Button>
          <Button
            type="button"
            className="min-h-11"
            aria-pressed={flow}
            variant={flow ? 'selection' : 'outline'}
            onClick={() => setSection('flow')}
          >
            {t('cashFlow')}
          </Button>
        </div>
        {flow ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button type="button" aria-label={common('addOperation')} />}
            >
              <PlusIcon aria-hidden="true" />
              {common('add')}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="min-h-11" onClick={() => add('income')}>
                {common('income')}
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11" onClick={() => add('expense')}>
                {common('expense')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button
            type="button"
            variant="default"
            aria-label={common('addOperation')}
            onClick={() => add('income')}
          >
            <PlusIcon aria-hidden="true" />
            {common('add')}
          </Button>
        )}
      </div>
      <IncomeReportFilters
        state={state}
        flow={flow}
        accountScopeVisibility={accountScopeVisibility}
        incomeSelection={
          <IncomeSelectionPicker
            owner={owner}
            picked={state.incomeSelection}
            update={state.setIncomeSelection}
          />
        }
      />
      {flow && (
        <>
          {!state.selectionIsDefault && (
            <p className="text-sm text-muted-foreground">{t('cashFlowScope')}</p>
          )}
          {renderFlow({ ...state.period, accountScope: state.accountScope })}
        </>
      )}
      <div hidden={flow} className="space-y-4 sm:space-y-6">
        {failed && (
          <div className="space-y-2">
            {report && (
              <p role="status" className="text-sm">
                {t('staleReport')}
              </p>
            )}
            <ApiErrorAlert error={failed.error} />
            <Button
              variant="outline"
              disabled={failed.isFetching}
              onClick={() => void failed.refetch()}
            >
              {common('retryJournal')}
            </Button>
          </div>
        )}
        <span role="status" className="sr-only">
          {pending ? t('loadingReport') : ''}
        </span>
        <div aria-busy={pending} className="space-y-4 sm:space-y-6">
          {pending && <IncomeReportSkeleton />}
          {report && (
            <>
              <IncomeReportTotals report={report} />
              {report.months.length ? (
                <IncomeReportMonths
                  months={report.months}
                  selected={state.month}
                  select={detail.mobile ? detail.selectFromTable : requestMonth}
                  selectFromChart={detail.mobile ? detail.selectFromChart : undefined}
                  opensDrawer={detail.mobile}
                  operationsId={operationsId}
                />
              ) : (
                <Empty className="min-h-24 border p-4">
                  <EmptyHeader>
                    <EmptyTitle>{t('emptyPeriod')}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              )}
              {!detail.mobile && operations}
              {detail.mobile && (
                <Drawer
                  swipeDirection="down"
                  open={detail.visible}
                  onOpenChange={(open) => {
                    if (!open) detail.close()
                  }}
                >
                  <DrawerContent closeLabel={t('closeOperations')} finalFocus={detail.opener}>
                    <DrawerTitle className="sr-only">{t('viewOperations')}</DrawerTitle>
                    <div className="px-2">
                      <ReportBoundaryTimes period={state.period} />
                    </div>
                    {operations}
                  </DrawerContent>
                </Drawer>
              )}
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
