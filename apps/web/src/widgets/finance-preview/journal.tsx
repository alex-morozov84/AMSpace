import { useId, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceTripMonth } from '@amcore/shared'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  LinkIcon,
  PaperclipIcon,
  PencilIcon,
} from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { useIsMobile } from '@/shared/hooks/use-mobile'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DataTableSurface } from '@/shared/ui/data-table-surface'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/ui/empty'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Timestamp } from '@/shared/ui/timestamp'

import { exactMoney } from './exact-money'
import { calendarFormat } from './finance-calendar'
import { moscowInstant, moscowMinute } from './journal-api'
import { JournalFiles } from './journal-files'
import { journalSurface } from './loading'
import { type Account, money, numericDate, type Operation, totals, type Trip } from './model'
import { OperationDetails } from './operation-details'
import { OperationTagBadges } from './operation-tag-badges'

function JournalColumnHeadings() {
  const t = useTranslations('financePreview')

  return (
    <TableHeader>
      <TableRow className="bg-muted hover:bg-muted [&>th]:font-semibold">
        <TableHead className="hidden md:table-cell">{t('date')}</TableHead>
        <TableHead>{t('operation')}</TableHead>
        <TableHead className="hidden md:table-cell">{t('category')}</TableHead>
        <TableHead className="hidden md:table-cell">{t('files')}</TableHead>
        <TableHead className="text-end">{t('sum')}</TableHead>
        <TableHead className="hidden w-12 md:table-cell">
          <span className="sr-only">{t('editOperation')}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

type TableProps = {
  rows: Operation[]
  accounts: Account[]
  trips: Trip[]
  edit: (row: Operation) => void
  attachmentOwner?: QueryOwner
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
        <Card key={label} className="min-w-0 gap-1 px-1.5 py-3 wrap-anywhere sm:p-5">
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
  attachmentOwner,
  tripGroups,
  tripDetail,
  inset,
  filterTag,
}: TableProps & { inset?: boolean; filterTag?: (id: string) => void }) {
  const t = useTranslations('financePreview')
  const mobile = useIsMobile()
  const [details, setDetails] = useState<{ row: Operation; mobile: boolean }>()
  const [detailsOpen, setDetailsOpen] = useState(false)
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
      data-journal-surface={inset ? undefined : true}
      className={inset ? undefined : journalSurface}
    >
      <Table>
        <JournalColumnHeadings />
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
                attachmentOwner={attachmentOwner}
                accounts={accounts}
                trips={trips}
                edit={edit}
              />
            ) : (
              <OperationRow
                key={row.id}
                row={row}
                active={details?.row.id === row.id}
                filterTag={filterTag}
                edit={() => edit(row)}
                showDetails={() => {
                  setDetails({ row, mobile })
                  setDetailsOpen(true)
                }}
                attachmentOwner={attachmentOwner}
              />
            )
          )}
        </TableBody>
      </Table>
      <OperationDetails
        row={details?.row}
        open={detailsOpen}
        mobile={details?.mobile ?? mobile}
        close={() => setDetailsOpen(false)}
        afterClose={() => setDetails(undefined)}
        edit={edit}
        account={accounts.find((account) => account.id === details?.row.account)}
        trip={trips.find((trip) => trip.id === details?.row.trip)}
        attachmentOwner={attachmentOwner}
        filterTag={filterTag}
      />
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
  attachmentOwner,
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
        <TableCell className="hidden md:table-cell">
          {calendarFormat(locale, {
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
        <TableCell className="hidden md:table-cell" />
      </TableRow>
      <TableRow id={id} aria-hidden={!open} inert={!open} className="border-0 hover:bg-transparent">
        <TableCell colSpan={6} className="p-0">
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
                    attachmentOwner={attachmentOwner}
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
  active,
  edit,
  showDetails,
  filterTag,
  attachmentOwner,
}: Pick<TableProps, 'attachmentOwner'> & {
  row: Operation
  active: boolean
  filterTag?: (id: string) => void
  edit: () => void
  showDetails: () => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const title = row.merchant?.value || row.description || row.category?.value || t(row.kind)
  const currentYear = moscowMinute(new Date()).slice(0, 4)
  const showYear = !row.at.startsWith(currentYear)
  const occurredAt = row.instant ?? moscowInstant(row.at)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <TableRow
      className={active ? 'cursor-pointer bg-selection/15 hover:bg-selection/15' : 'cursor-pointer'}
      data-state={active ? 'active' : undefined}
      onClick={(event) => {
        const target = event.target
        if (
          !(target instanceof Element) ||
          !event.currentTarget.contains(target) ||
          target.closest('a,button') ||
          window.getSelection()?.toString()
        )
          return
        trigger.current?.focus({ preventScroll: true })
        showDetails()
      }}
    >
      <TableCell className="hidden text-sm md:table-cell">
        <Timestamp value={occurredAt} timeZone="Europe/Moscow" showYear={showYear} />
      </TableCell>
      <TableCell className="min-w-0 whitespace-normal">
        <Button
          ref={trigger}
          variant="ghost"
          className="h-auto w-full max-w-full flex-col items-start gap-0.5 px-1 text-start whitespace-normal hover:bg-transparent"
          aria-haspopup="dialog"
          aria-current={active || undefined}
          aria-description={t('openOperationDetails', { name: title })}
          onClick={showDetails}
        >
          <span className="text-xs font-semibold text-foreground md:hidden [&_time>span:last-child]:font-normal [&_time>span:last-child]:text-muted-foreground">
            <Timestamp
              value={occurredAt}
              timeZone="Europe/Moscow"
              variant="inline"
              showYear={showYear}
            />
          </span>
          <span className="min-w-0 break-words">
            {title}
            {row.source && (
              <small className="block text-muted-foreground wrap-anywhere">{row.source.name}</small>
            )}
            {row.category?.value && (
              <small className="block text-muted-foreground md:hidden">{row.category.value}</small>
            )}
            {(!row.category ||
              row.category.mode === 'review' ||
              row.merchant?.mode === 'review') && (
              <span className="mt-0.5 inline-block rounded-sm bg-warning-soft px-1.5 text-xs text-warning">
                {t('needsReview')}
              </span>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground empty:hidden md:hidden">
            {(row.files.length > 0 || Boolean(row.storedFiles?.length)) && (
              <span className="inline-flex items-center gap-0.5 md:hidden" aria-label={t('files')}>
                <PaperclipIcon aria-hidden="true" className="size-3" />
                {row.files.length + (row.storedFiles?.length ?? 0)}
              </span>
            )}
            {!!row.receiptLinks?.length && (
              <span className="inline-flex items-center gap-0.5 md:hidden">
                <LinkIcon aria-hidden="true" className="size-3" />
                <span aria-hidden="true">{row.receiptLinks.length}</span>
                <span className="sr-only">
                  {t('receiptLinkCount', { count: row.receiptLinks.length })}
                </span>
              </span>
            )}
          </span>
          {row.note?.trim() && (
            <span className="line-clamp-1 max-w-[48vw] break-all font-normal text-muted-foreground md:max-w-xs">
              {row.note}
            </span>
          )}
        </Button>
        {Boolean(row.tags?.length) && (
          <div className="px-1 md:mt-1">
            <OperationTagBadges tags={row.tags ?? []} filterTag={filterTag} />
          </div>
        )}
      </TableCell>
      <TableCell className="hidden max-w-48 whitespace-normal break-words md:table-cell">
        {row.category?.value || '-'}
      </TableCell>
      <TableCell className="hidden max-w-40 whitespace-normal md:table-cell">
        <JournalFiles row={row} attachmentOwner={attachmentOwner} />
      </TableCell>
      <TableCell
        className={
          row.kind === 'income' ? 'text-end text-success tabular-nums' : 'text-end tabular-nums'
        }
      >
        <span className="inline-flex items-center gap-1">
          {row.kind === 'income' ? '+' : '-'}
          {money(row.amount, locale)}
          <ChevronRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground md:hidden"
          />
        </span>
      </TableCell>
      <TableCell className="hidden w-12 text-end md:table-cell">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={edit}
          aria-label={t('editOperation')}
          title={t('editOperation')}
        >
          <PencilIcon aria-hidden="true" />
        </Button>
      </TableCell>
    </TableRow>
  )
}
