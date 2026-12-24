import { useLocale, useTranslations } from 'next-intl'

import { moscowMinute } from './journal-api'
import type { ReportBounds } from './reconciliation'
import { incomeReportDateRange } from './report-period'

export function incomeReportDays({ after, through }: ReportBounds) {
  return {
    from: moscowMinute(new Date(Date.parse(after) + 1)).slice(0, 10),
    to: moscowMinute(new Date(through)).slice(0, 10),
  }
}

function moscowBoundaryTime(value: string, locale: string) {
  const date = new Date(value)
  const milliseconds = date.getUTCMilliseconds()
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Moscow',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: date.getUTCSeconds() || milliseconds ? '2-digit' : undefined,
    fractionalSecondDigits: milliseconds ? 3 : undefined,
  }).format(date)
}

export function ReportBoundaryTimes({ period }: { period: ReportBounds }) {
  const t = useTranslations('financePreview.incomeReport')
  const locale = useLocale()
  const wholeDays = incomeReportDateRange(incomeReportDays(period))
  const { after, through } = period
  const preciseStart = Date.parse(after) !== Date.parse(wholeDays.after)
  const preciseEnd = Date.parse(through) !== Date.parse(wholeDays.through)
  if (!preciseStart && !preciseEnd) return null
  return (
    <ul className="mt-1 text-sm text-muted-foreground">
      {preciseStart && <li>{t('preciseStart', { time: moscowBoundaryTime(after, locale) })}</li>}
      {preciseEnd && <li>{t('preciseEnd', { time: moscowBoundaryTime(through, locale) })}</li>}
    </ul>
  )
}
