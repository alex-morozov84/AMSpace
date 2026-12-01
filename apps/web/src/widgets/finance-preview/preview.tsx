'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { financeCatalogNameKey } from '@amcore/shared'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Tabs, TabsContent } from '@/shared/ui/tabs'
import { toast } from '@/shared/ui/toast'

import { useAttachmentUrls } from './attachment-urls'
import { BalancePanel } from './balance'
import { type Catalogs, type EditorState, OperationEditor } from './editor'
import { FilterBar, filterRows, journalFilters, reportFilters } from './filters'
import { JournalTable, Metrics } from './journal'
import {
  currentMoment,
  initialAccounts,
  initialOperations,
  initialPoints,
  initialTrips,
  type Kind,
  type Operation,
  sampleExpense,
} from './model'
import { FinanceNavigation, type FinancePanel } from './navigation'
import { ExportDialog, MonthlyReport } from './reports'
import { TripModeNotice, useTripMode } from './trip-mode'
import { TripsPanel } from './trips'

const collected = (kind: Kind) => [
  ...new Set(
    initialOperations.flatMap((row) =>
      row.kind === kind && row.category ? [row.category.value] : []
    )
  ),
]
const initialCatalogs: Catalogs = {
  expense: collected('expense'),
  income: collected('income'),
  merchant: [
    ...new Set(initialOperations.flatMap((row) => (row.merchant ? [row.merchant.value] : []))),
  ],
}
function upsert<T extends { id: string }>(rows: T[], value: T) {
  return rows.some((row) => row.id === value.id)
    ? rows.map((row) => (row.id === value.id ? value : row))
    : [...rows, value]
}

export function FinancePreview() {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [panel, setPanel] = useState<FinancePanel>('operations')
  const [editor, setEditor] = useState<EditorState>()
  const [exporting, setExporting] = useState(false)
  const [rows, setRows] = useState(() =>
    initialOperations.map((row) =>
      row.id === sampleExpense.id
        ? { ...row, files: [{ name: t('demoReceipt'), url: '/finance-preview-receipt.pdf' }] }
        : row
    )
  )
  const attachmentUrls = useAttachmentUrls(rows, Boolean(editor))
  const [trips, setTrips] = useState(initialTrips)
  const [accounts, setAccounts] = useState(initialAccounts)
  const [points, setPoints] = useState(initialPoints)
  const [journal, setJournal] = useState(journalFilters)
  const [report, setReport] = useState(reportFilters)
  const [catalogs, setCatalogs] = useState(initialCatalogs)
  const [favorites, setFavorites] = useState<Catalogs>({
    expense: [sampleExpense.category!.value],
    income: [],
    merchant: sampleExpense.merchant ? [sampleExpense.merchant.value] : [],
  })
  const [placeFavorites, setPlaceFavorites] = useState<Record<string, string[]>>(() =>
    sampleExpense.category && sampleExpense.merchant
      ? { [financeCatalogNameKey(sampleExpense.category.value)]: [sampleExpense.merchant.value] }
      : {}
  )
  const categoryPlaces = new Map<string, { items: string[]; favorites: string[] }>()
  for (const { kind, category, merchant } of rows) {
    if (kind !== 'expense' || !category || !merchant || merchant.mode === 'review') continue
    const key = financeCatalogNameKey(category.value)
    const group = categoryPlaces.get(key) ?? { items: [], favorites: placeFavorites[key] ?? [] }
    if (!group.items.includes(merchant.value)) group.items.push(merchant.value)
    categoryPlaces.set(key, group)
  }
  for (const [key, items] of Object.entries(placeFavorites)) {
    if (!categoryPlaces.has(key)) categoryPlaces.set(key, { items, favorites: items })
  }
  const { activeId, setActive, ready } = useTripMode()
  const [dismissedTrip, setDismissedTrip] = useState('')
  const today = currentMoment().slice(0, 10)
  const activeTrip = trips.find((trip) => trip.id === activeId)
  const ongoing = trips.filter((trip) => trip.start <= today && today <= trip.end)
  const suggested =
    ready && ongoing.length === 1 && ongoing[0]?.id !== dismissedTrip ? ongoing[0] : undefined
  function changeTripMode(id: string) {
    if (!id && activeId) setDismissedTrip(activeId)
    setActive(id)
  }
  const tripNotice = (
    <TripModeNotice
      active={activeTrip}
      expired={Boolean(activeTrip && activeTrip.end < today)}
      suggested={suggested}
      change={changeTripMode}
    />
  )
  const shown = filterRows(rows, journal)
  const reportRows = filterRows(rows, report)
  const edit = (operation: Operation) => setEditor({ kind: operation.kind, operation })
  const open = (kind: Kind, trip?: string) =>
    setEditor({ kind, trip: kind === 'expense' ? (trip ?? activeTrip?.id) : undefined })

  function save(operation: Operation) {
    const { category, merchant } = operation
    setCatalogs((previous) => ({
      ...previous,
      [operation.kind]:
        category?.mode === 'create'
          ? [...new Set([...previous[operation.kind], category.value])]
          : previous[operation.kind],
      merchant:
        merchant?.mode === 'create'
          ? [...new Set([...previous.merchant, merchant.value])]
          : previous.merchant,
    }))
    setRows((current) =>
      upsert(current, {
        ...operation,
        category: category?.mode === 'create' ? { value: category.value } : category,
        merchant: merchant?.mode === 'create' ? { value: merchant.value } : merchant,
      })
    )
    if (!editor?.operation && !operation.trip)
      setJournal({ ...journalFilters(), period: 'all', interval: {} })
    setEditor(undefined)
    toast.add({ type: 'success', title: t('saved') })
  }
  function remove(id: string) {
    setRows((current) => current.filter((row) => row.id !== id))
    setEditor(undefined)
    toast.add({ type: 'success', title: t('deleted') })
  }

  return (
    <div className="finance-preview space-y-4 max-sm:-mx-2">
      <section
        className="space-y-4 max-sm:pb-[calc(8rem+env(safe-area-inset-bottom))]"
        lang={locale}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
            <p className="text-sm text-muted-foreground">{t('demo')}</p>
          </div>
          <div className="ms-auto flex gap-2 sm:ms-0">
            <Button
              className="finance-preview-action max-sm:h-12 max-sm:px-4"
              onClick={() => open('expense')}
            >
              {t('expense')}
            </Button>
            <Button
              variant="outline"
              className="max-sm:h-12 max-sm:px-4"
              onClick={() => open('income')}
            >
              {t('income')}
            </Button>
          </div>
        </header>
        {tripNotice}
        <Tabs
          className="gap-4"
          value={panel}
          onValueChange={(value) => setPanel(value as FinancePanel)}
        >
          <FinanceNavigation add={() => open('expense')} />
          <TabsContent value="operations" keepMounted className="space-y-4">
            <Metrics rows={shown} />
            <Card className="p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{t('operations')}</h2>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={() => setJournal(journalFilters())}>
                    {t('resetFilters')}
                  </Button>
                  <Button variant="outline" onClick={() => setExporting(true)}>
                    {t('export')}
                  </Button>
                </div>
              </div>
              <FilterBar rows={rows} accounts={accounts} value={journal} change={setJournal} />
              <JournalTable rows={shown} accounts={accounts} trips={trips} edit={edit} group />
            </Card>
          </TabsContent>
          <TabsContent value="reports" keepMounted className="space-y-4">
            <Metrics rows={reportRows} />
            <Card className="p-4 sm:p-6">
              <h2 className="text-lg font-semibold">{t('monthly')}</h2>
              <FilterBar rows={rows} accounts={accounts} value={report} change={setReport} report />
              <MonthlyReport
                rows={reportRows}
                filters={report}
                accounts={accounts}
                trips={trips}
                edit={edit}
              />
            </Card>
          </TabsContent>
          <TabsContent value="trips" keepMounted>
            <TripsPanel
              rows={rows}
              accounts={accounts}
              trips={trips}
              edit={edit}
              addTrip={(trip) => setTrips((previous) => [...previous, trip])}
              openExpense={(trip) => open('expense', trip)}
              activeTrip={activeTrip?.id}
              changeTripMode={changeTripMode}
              tripModeReady={ready}
            />
          </TabsContent>
          <TabsContent value="balance" keepMounted>
            <BalancePanel
              rows={rows}
              accounts={accounts}
              trips={trips}
              edit={edit}
              points={points}
              saveAccount={(account) => setAccounts((current) => upsert(current, account))}
              savePoint={(point) => setPoints((current) => upsert(current, point))}
            />
          </TabsContent>
        </Tabs>
      </section>
      {editor && (
        <OperationEditor
          state={editor}
          accounts={accounts}
          trips={trips}
          catalogs={catalogs}
          favorites={favorites}
          categoryPlaces={categoryPlaces}
          toggleFavorite={(group, value, category) => {
            const toggle = (items: string[]) =>
              items.includes(value) ? items.filter((item) => item !== value) : [...items, value]
            if (category) {
              const key = financeCatalogNameKey(category)
              setPlaceFavorites((previous) => ({
                ...previous,
                [key]: toggle(previous[key] ?? []),
              }))
            } else {
              setFavorites((previous) => ({ ...previous, [group]: toggle(previous[group]) }))
            }
          }}
          close={() => setEditor(undefined)}
          save={save}
          remove={remove}
          createAttachment={attachmentUrls.create}
          discardAttachment={attachmentUrls.discard}
        />
      )}
      {exporting && (
        <ExportDialog
          rows={shown}
          filters={journal}
          accounts={accounts}
          trips={trips}
          close={() => setExporting(false)}
        />
      )}
    </div>
  )
}
