import type { RefObject } from 'react'
import { useLocale, useTranslations } from 'next-intl'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/ui/empty'

import { incomeMonthLabel } from './income-report-months'
import { IncomeReportOperationRow } from './income-report-operation-row'
import { IncomeMonthSkeleton } from './income-report-skeleton'
import type { useIncomeReport } from './use-income-report'

export function IncomeReportOperations({
  id,
  state,
  owner,
  heading,
}: {
  id: string
  state: ReturnType<typeof useIncomeReport>
  owner: QueryOwner
  heading: RefObject<HTMLHeadingElement | null>
}) {
  const t = useTranslations('financePreview.incomeReport')
  const common = useTranslations('financePreview')
  const locale = useLocale()
  const { month, operations, rows, operation, selectOperation } = state

  const monthIndex = state.report?.months.findIndex((entry) => entry.month === month) ?? -1
  const monthCount = state.report?.months[monthIndex]?.count ?? 0
  const loadError = operations.isError && !operations.isFetchNextPageError
  const initialError = loadError && !operations.data

  return (
    <section id={id} hidden={!month} className="space-y-3 px-2 py-3">
      {month && (
        <>
          <h3 ref={heading} tabIndex={-1} className="scroll-mt-20 text-base font-semibold">
            {t('monthOperations', { month: incomeMonthLabel(month, locale) })}
          </h3>
          {loadError && (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                {t(initialError ? 'operationsUnavailable' : 'staleReport')}
              </p>
              <ApiErrorAlert error={operations.error} />
              <Button
                variant="outline"
                className="min-h-11 scroll-mb-28"
                disabled={operations.isFetching}
                onClick={() => {
                  heading.current?.focus()
                  void operations.refetch()
                }}
              >
                {common('retryJournal')}
              </Button>
            </div>
          )}
          <span role="status" className="sr-only">
            {operations.isPending ? t('loadingOperations') : ''}
          </span>
          {!initialError && (
            <div className="space-y-3" aria-busy={operations.isPending}>
              {operations.isPending && <IncomeMonthSkeleton count={monthCount} />}
              {operations.data && !rows.length && (
                <Empty className="min-h-24 border p-4">
                  <EmptyHeader>
                    <EmptyTitle>{t('emptyMonth')}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              )}
              {rows.length > 0 && (
                <ul className="divide-y border-y">
                  {rows.map((row) => (
                    <IncomeReportOperationRow
                      key={row.id}
                      row={row}
                      owner={owner}
                      receiptIcon
                      active={row.id === operation?.id}
                      toggle={() => selectOperation(row.id === operation?.id ? undefined : row.id)}
                    />
                  ))}
                </ul>
              )}
              {operations.isFetchNextPageError && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t('nextPageUnavailable')}</p>
                  <ApiErrorAlert error={operations.error} />
                </div>
              )}
              {operations.hasNextPage && (
                <Button
                  variant="outline"
                  className="min-h-11 scroll-mb-28"
                  disabled={operations.isFetching}
                  onClick={() => void operations.fetchNextPage({ cancelRefetch: false })}
                >
                  {operations.isFetchNextPageError
                    ? common('retryJournal')
                    : common('loadMoreJournal')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
