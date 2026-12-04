import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceOperationList, FinanceTotals } from '@amcore/shared'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { toast } from '@/shared/ui/toast'

import { exactMoney } from './exact-money'
import { type ExportFormat, fileGenerators, saveExport } from './export-files'
import { type Filters, periodText } from './filters'
import { asJournalRow, listOperations } from './journal-api'
import { type Account, type Operation, type Trip, tripLabel } from './model'
import { asOperationFilters } from './server-filters'
import { useCloseRequest } from './use-close-request'

const formats = [
  { value: 'csv', label: 'CSV' },
  { value: 'xlsx', label: 'Excel (.xlsx)' },
  { value: 'pdf', label: 'PDF' },
] as const

type Props = {
  owner: QueryOwner
  filters: Filters
  accounts: Account[]
  trips: Trip[]
  totals: FinanceTotals
  close: () => void
}

async function exportRows(
  owner: QueryOwner,
  filters: Filters,
  signal: AbortSignal
): Promise<Operation[]> {
  const query = asOperationFilters(filters)
  const rows: Operation[] = []
  let cursor: FinanceOperationList['next'] = null
  do {
    const page = await listOperations(owner, cursor, signal, query)
    rows.push(...page.items.map(asJournalRow))
    cursor = page.next
  } while (cursor && !signal.aborted)
  return rows
}

export function ServerExport({ owner, filters, accounts, trips, totals, close }: Props) {
  useCloseRequest('export', close)
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const request = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  useEffect(() => () => request.current?.abort(), [])
  const selectedTrip = trips.find(({ id }) => id === filters.trips)
  const scope = [
    periodText(filters, locale, t('allTime')),
    filters.kind === 'expense' ? t('expenses') : filters.kind === 'income' ? t('incomes') : '',
    ...filters.categories.map((name) => (name === 'needsReview' ? t('needsReview') : name)),
    filters.trips === 'without'
      ? t('withoutTrips')
      : filters.trips === 'only'
        ? t('onlyTrips')
        : selectedTrip && tripLabel(selectedTrip, locale),
    accounts.find((account) => account.id === filters.account)?.name,
  ]
    .filter(Boolean)
    .join(' / ')

  async function download(format: ExportFormat) {
    if (busy) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError(undefined)
    try {
      const rows = await exportRows(owner, filters, controller.signal)
      if (controller.signal.aborted) return
      const amounts = rows.reduce(
        (sum, row) => {
          sum[row.kind] += BigInt(row.amount)
          return sum
        },
        { income: BigInt(0), expense: BigInt(0) }
      )
      const blob = await fileGenerators[format]({
        title: t('operations'),
        scope: scope + ' / ' + t('entries', { count: rows.length }),
        totals:
          t('incomes') +
          ' ' +
          exactMoney(amounts.income, locale) +
          ' / ' +
          t('expenses') +
          ' ' +
          exactMoney(amounts.expense, locale),
        headers: [
          t('date'),
          t('time'),
          t('type'),
          t('amount'),
          t('category'),
          t('shop'),
          t('description'),
          t('account'),
          t('trip'),
          t('note'),
        ],
        rows: rows.map((row) => [
          row.at.slice(0, 10),
          row.at.slice(11),
          t(row.kind),
          row.amount / 100,
          row.category?.value ?? t('needsReview'),
          row.merchant?.value ?? '',
          row.description ?? '',
          accounts.find(({ id }) => id === row.account)?.name ?? '',
          trips.filter(({ id }) => id === row.trip).map((trip) => tripLabel(trip, locale))[0] ?? '',
          row.note ?? '',
        ]),
      })
      if (controller.signal.aborted) return
      saveExport(blob, format)
      toast.add({ title: t('exportStarted') })
      close()
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent closeLabel={t('close')}>
        <DialogHeader>
          <DialogTitle>{t('exportTitle')}</DialogTitle>
          <DialogDescription>
            {scope} / {t('entries', { count: totals.count })}
          </DialogDescription>
        </DialogHeader>
        <ApiErrorAlert error={error} />
        <div className="grid gap-2 sm:grid-cols-3">
          {formats.map(({ value, label }) => (
            <Button
              key={value}
              variant="outline"
              type="button"
              className="max-sm:min-h-11"
              disabled={busy}
              onClick={() => void download(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
