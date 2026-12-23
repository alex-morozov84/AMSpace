import { journalFilters } from './filters'
import { moscowMinute } from './journal-api'
import type { ReportBounds } from './reconciliation'

export function reportRange({ after, through }: ReportBounds) {
  const interval = {
    from: moscowMinute(new Date(after)).slice(0, 10),
    to: moscowMinute(new Date(through)).slice(0, 10),
  }
  return { ...journalFilters(), period: 'days', interval, customRange: interval }
}
