import { FINANCE_INCOME_REPORT_MAX_MONTHS, type FinanceIncomeReportQuery } from '@amcore/shared'

import { BadRequestException } from '../../common/exceptions/index.js'

const moscowMonth = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
})

function monthIndex(instant: Date): number {
  const [year, month] = moscowMonth.format(instant).split('-').map(Number)
  return year! * 12 + month! - 1
}

function monthKey(index: number): string {
  const year = String(Math.floor(index / 12)).padStart(4, '0')
  const month = String((index % 12) + 1).padStart(2, '0')
  return year + '-' + month
}

export function financeIncomePeriod(
  { after, through }: Pick<FinanceIncomeReportQuery, 'after' | 'through'>,
  now = new Date()
): { months: string[]; futureMonth?: string } {
  // The left bound is exclusive and all stored instants have millisecond precision.
  const first = monthIndex(new Date(Date.parse(after) + 1))
  const last = monthIndex(new Date(through))
  const current = monthIndex(now)
  if (last - first + 1 > FINANCE_INCOME_REPORT_MAX_MONTHS)
    throw new BadRequestException('Finance income report supports at most 120 calendar months')
  const count = Math.max(0, Math.min(last, current) - first + 1)
  return {
    months: Array.from({ length: count }, (_, i) => monthKey(first + i)),
    futureMonth: last > current ? monthKey(current + 1) : undefined,
  }
}
