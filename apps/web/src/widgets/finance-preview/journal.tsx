import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo, FinanceTripMonth } from '@amcore/shared'
import { ChevronDownIcon, PaperclipIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DataTableSurface } from '@/shared/ui/data-table-surface'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/ui/empty'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Timestamp } from '@/shared/ui/timestamp'

import { exactMoney } from './exact-money'
import { type Account, money, numericDate, type Operation, totals, type Trip } from './model'

type TableProps = {
  rows: Operation[]
  accounts: Account[]
  trips: Trip[]
  edit: (row: Operation) => void
  openStoredFile?: (row: Operation, attachment: FinanceAttachmentInfo) => void
  group?: boolean
  tripGroups?: FinanceTripMonth[]
  tripDetail?: (trip: Trip, month: string) => React.ReactNode
}

export function Metrics({
  rows,
  exact,
}: {
  rows?: Operation[]
  exact?: { income: string; expense: string }
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const loaded = totals(rows ?? [])
  const income = BigInt(exact?.income ?? loaded.income)
  const expense = BigInt(exact?.expense ?? loaded.expense)
  return (
    <div className="grid grid-cols-3 gap-2">
      {(
        [
          [t('incomes'), income],
          [t('expenses'), expense],
          [t('net'), income - expense],
        ] as const
      ).map(([label, amount], index) => (
        <Card key={label} className="gap-1 p-3 sm:p-5">
          <span className="text-xs text-muted-foreground">{label}</span>
          <strong
            className={
              index === 0 && amount > BigInt(0)
                ? 'text-sm text-success tabular-nums sm:text-2xl'
                : 'text-sm tabular-nums sm:text-2xl'
            }
          >
            {exactMoney(amount, locale)}
          </strong>
        </Card>
      ))}
    </div>
  )
}

export function JournalTable({
  rows,
  accounts,
  trips,
  edit,
  group,
  openStoredFile,
  tripGroups,
  tripDetail,
  inset,
}: TableProps & { inset?: boolean }) {
  const t = useTranslations('financePreview')
  if (!rows.length)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{t('empty')}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  const groups = new Map<string, Operation[]>()
  const entries: Array<{ row: Operation; key?: string; trip?: Trip }> = []
  for (const row of rows) {
    const trip = group && trips.find((item) => item.id === row.trip)
    if (!trip) {
      entries.push({ row })
      continue
    }
    const key = row.at.slice(0, 7) + ':' + trip.id
    const existing = groups.get(key)
    if (existing) existing.push(row)
    else {
      groups.set(key, [row])
      entries.push({ row, key, trip })
    }
  }
  return (
    <DataTableSurface
      className={
        inset ? undefined : 'max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none'
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('date')}</TableHead>
            <TableHead>{t('operation')}</TableHead>
            <TableHead className="hidden md:table-cell">{t('account')}</TableHead>
            <TableHead className="hidden md:table-cell">{t('files')}</TableHead>
            <TableHead className="text-end">{t('sum')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map(({ row, key, trip }) =>
            key && trip ? (
              <TripRows
                key={key}
                trip={trip}
                month={row.at.slice(0, 7)}
                rows={groups.get(key)!}
                summary={tripGroups?.find(
                  ({ month, tripId }) => month === row.at.slice(0, 7) && tripId === trip.id
                )}
                detail={tripDetail}
                openStoredFile={openStoredFile}
                accounts={accounts}
                trips={trips}
                edit={edit}
              />
            ) : (
              <OperationRow
                key={row.id}
                row={row}
                accounts={accounts}
                edit={edit}
                openStoredFile={openStoredFile}
              />
            )
          )}
        </TableBody>
      </Table>
    </DataTableSurface>
  )
}

function TripRows({
  rows,
  accounts,
  trips,
  edit,
  trip,
  month,
  summary,
  detail,
  openStoredFile,
}: TableProps & {
  trip: Trip
  month: string
  summary?: FinanceTripMonth
  detail?: TableProps['tripDetail']
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const id = useId()
  const [open, setOpen] = useState(false)
  const toggle = () => setOpen((value) => !value)
  return (
    <>
      <TableRow className="cursor-pointer bg-selection/5 hover:bg-selection/10" onClick={toggle}>
        <TableCell>
          {new Intl.DateTimeFormat(locale, {
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          }).format(new Date(month + '-01T00:00Z'))}
        </TableCell>
        <TableCell className="whitespace-normal">
          <Button
            variant="ghost"
            className="h-auto justify-start whitespace-normal text-start"
            aria-expanded={open}
            aria-controls={id}
            onClick={(event) => {
              event.stopPropagation()
              toggle()
            }}
          >
            <ChevronDownIcon
              aria-hidden="true"
              className={
                open
                  ? 'rotate-180 motion-safe:transition-transform'
                  : 'motion-safe:transition-transform'
              }
            />
            <span>
              {trip.name}
              <span className="block text-xs text-muted-foreground">
                {t('entries', { count: summary?.count ?? rows.length })}
              </span>
            </span>
          </Button>
          <div className="max-w-44 text-xs text-muted-foreground sm:max-w-none">
            {t('tripDateRange', {
              start: numericDate(trip.start, locale),
              end: numericDate(trip.end, locale),
            })}
          </div>
        </TableCell>
        <TableCell className="hidden md:table-cell">{t('trip')}</TableCell>
        <TableCell className="hidden md:table-cell" />
        <TableCell className="text-end tabular-nums">
          {summary
            ? exactMoney(-BigInt(summary.expense), locale)
            : money(-totals(rows).expense, locale)}
        </TableCell>
      </TableRow>
      <TableRow id={id} aria-hidden={!open} inert={!open} className="border-0 hover:bg-transparent">
        <TableCell colSpan={5} className="p-0">
          <div
            className={
              open
                ? 'grid grid-rows-[1fr] motion-safe:transition-[grid-template-rows]'
                : 'grid grid-rows-[0fr] motion-safe:transition-[grid-template-rows]'
            }
          >
            <div className="min-h-0 overflow-hidden">
              <div className="border-s-2 border-selection/60 bg-selection/5 p-1 sm:p-2">
                {detail ? (
                  open && detail(trip, month)
                ) : (
                  <JournalTable
                    rows={rows}
                    accounts={accounts}
                    trips={trips}
                    edit={edit}
                    inset
                    openStoredFile={openStoredFile}
                  />
                )}
              </div>
            </div>
          </div>
        </TableCell>
      </TableRow>
    </>
  )
}

function OperationRow({
  row,
  accounts,
  edit,
  openStoredFile,
}: Pick<TableProps, 'accounts' | 'edit' | 'openStoredFile'> & { row: Operation }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const title = row.merchant?.value || row.description || row.category?.value
  return (
    <TableRow>
      <TableCell className="text-xs sm:text-sm">
        <Timestamp value={row.at + 'Z'} timeZone="UTC" />
      </TableCell>
      <TableCell className="min-w-0 whitespace-normal">
        <Button
          variant="ghost"
          className="h-auto max-w-full justify-start px-1 text-start whitespace-normal"
          onClick={() => edit(row)}
        >
          <span className="min-w-0 break-words">
            {title || t(row.kind)}
            {row.category?.value && (
              <small className="block text-muted-foreground">{row.category.value}</small>
            )}
            {(!row.category ||
              row.category.mode === 'review' ||
              row.merchant?.mode === 'review') && (
              <span className="mt-0.5 inline-block rounded-sm bg-warning-soft px-1.5 text-xs text-warning">
                {t('needsReview')}
              </span>
            )}
          </span>
          {(row.files.length > 0 || Boolean(row.storedFiles?.length)) && (
            <span className="inline-flex items-center gap-0.5 md:hidden" aria-label={t('files')}>
              <PaperclipIcon aria-hidden="true" className="size-3" />
              {row.files.length + (row.storedFiles?.length ?? 0)}
            </span>
          )}
        </Button>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        {accounts.find((account) => account.id === row.account)?.name ?? '-'}
      </TableCell>
      <TableCell className="hidden max-w-40 whitespace-normal md:table-cell">
        {row.files.length
          ? row.files.map((file) => (
              <a
                key={file.url}
                className="block break-all underline"
                href={file.url}
                target="_blank"
                rel="noreferrer"
              >
                {file.name}
              </a>
            ))
          : !row.storedFiles?.length && '-'}
        {openStoredFile &&
          row.storedFiles?.map((file) => (
            <Button
              key={file.id}
              variant="link"
              className="h-auto max-w-full justify-start px-0 py-1"
              type="button"
              onClick={() => openStoredFile(row, file)}
            >
              <span className="truncate">{file.name}</span>
            </Button>
          ))}
      </TableCell>
      <TableCell
        className={
          row.kind === 'income' ? 'text-end text-success tabular-nums' : 'text-end tabular-nums'
        }
      >
        {row.kind === 'income' ? '+' : '-'}
        {money(row.amount, locale)}
      </TableCell>
    </TableRow>
  )
}
