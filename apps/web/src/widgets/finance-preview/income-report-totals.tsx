import type { ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceIncomeReport } from '@amcore/shared'

import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog'

import { exactMoney } from './exact-money'

export function IncomeReportTotals({ report }: { report: FinanceIncomeReport }) {
  const t = useTranslations('financePreview.incomeReport')
  const locale = useLocale()
  const { totals, allocation, allocationByGroup, monthCount } = report
  const money = (minor: string | null) =>
    minor === null ? t('unavailable') : exactMoney(BigInt(minor), locale)
  const amounts = [
    { label: t('averageNet'), amount: totals.averageNetMinor, primary: true },
    { label: t('averageGross'), amount: totals.averageGrossMinor },
    { label: t('periodNet'), amount: totals.netMinor },
    { label: t('periodGross'), amount: totals.grossMinor },
  ]

  return (
    <section aria-label={t('totals')} className="space-y-3 border-y py-4">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-4">
        {amounts.map(({ label, amount, primary }) => (
          <div className="min-w-0 space-y-0.5" key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd
              className={
                primary
                  ? 'text-xl font-semibold break-words tabular-nums sm:text-2xl'
                  : 'text-base font-medium break-words tabular-nums sm:text-lg'
              }
            >
              {money(amount)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{t('monthBasis', { count: monthCount })}</p>
      {report.cashFlowDifference && (
        <dl className="grid gap-1 text-sm sm:grid-cols-2">
          {(['pendingIncomeMinor', 'otherExpenseMinor'] as const).map((field) => {
            const amount = report.cashFlowDifference?.[field]
            if (!amount || amount === '0') return null
            return (
              <div className="flex flex-wrap gap-x-2" key={field}>
                <dt className="text-muted-foreground">{t(field)}</dt>
                <dd className="tabular-nums">{money(amount)}</dd>
              </div>
            )
          })}
        </dl>
      )}
      <Calculation label={t('explain')}>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t('directDeductions')}</dt>
            <dd>{money(totals.directDeductionMinor)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              {t(allocationByGroup?.length ? 'includedGroupDeductions' : 'actualGroupDeductions')}
            </dt>
            <dd>{money(allocation?.groupDeductionMinor ?? totals.groupDeductionMinor)}</dd>
          </div>
          {allocation && (
            <>
              <div>
                <dt className="text-muted-foreground">{t('groupGross')}</dt>
                <dd>{money(allocation.groupGrossMinor)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('projectShare')}</dt>
                <dd>{money(allocation.shareMinor)}</dd>
              </div>
            </>
          )}
        </dl>
        {allocationByGroup?.map((row) => (
          <section key={row.groupId} className="space-y-1 border-t pt-2">
            <h3 className="font-medium">{row.groupName}</h3>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">{t('actualGroupDeductions')}</dt>
                <dd>{money(row.groupDeductionMinor)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('selectedShare')}</dt>
                <dd>{money(row.shareMinor)}</dd>
              </div>
            </dl>
            <p className="text-muted-foreground">
              {row.calculated
                ? t('selectedShareExplanation', {
                    selected: money(row.selectedGrossMinor),
                    group: money(row.groupGrossMinor),
                  })
                : t('unallocated', { amount: money(row.groupDeductionMinor) })}
            </p>
          </section>
        ))}
        {totals.averageNetMinor !== null && (
          <p className="mt-2 text-muted-foreground">
            {t('netAverageCalculation', {
              gross: money(totals.grossMinor),
              direct: money(totals.directDeductionMinor),
              group: money(totals.groupDeductionMinor),
              net: money(totals.netMinor),
              count: monthCount,
              average: money(totals.averageNetMinor),
            })}
          </p>
        )}
        {allocation?.calculated && (
          <p className="mt-2 text-muted-foreground">
            {t('shareExplanation', {
              project: money(totals.grossMinor),
              group: money(allocation.groupGrossMinor),
              deduction: money(allocation.groupDeductionMinor),
            })}
          </p>
        )}
        {(totals.unallocatedDeductionMinor !== '0' ||
          (allocation?.groupGrossMinor === '0' && allocation.groupDeductionMinor !== '0')) && (
          <p className="mt-2 text-muted-foreground">
            {t('unallocated', {
              amount: money(allocation?.groupDeductionMinor ?? totals.unallocatedDeductionMinor),
            })}
          </p>
        )}
      </Calculation>
    </section>
  )
}

function Calculation({ label, children }: { label: string; children: ReactNode }) {
  const common = useTranslations('financePreview')
  const t = useTranslations('financePreview.incomeReport')
  return (
    <Dialog>
      <DialogTrigger
        render={<Button type="button" variant="outline" className="min-h-11 whitespace-normal" />}
      >
        {label}
      </DialogTrigger>
      <DialogContent
        closeLabel={common('close')}
        className="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
      >
        <DialogTitle className="pe-8">{label}</DialogTitle>
        <DialogDescription className="sr-only">{t('totals')}</DialogDescription>
        <div className="space-y-2">{children}</div>
      </DialogContent>
    </Dialog>
  )
}
