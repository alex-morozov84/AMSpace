'use client'

import { lazy, Suspense, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { FinanceOperationList } from '@amcore/shared'
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { useCurrentUser } from '@/entities/user'
import { ClientErrorCode, ClientStateError } from '@/shared/api/error-codes'
import { getRetryAfterMs } from '@/shared/api/errors'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
  queryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Tabs, TabsContent } from '@/shared/ui/tabs'
import { toast } from '@/shared/ui/toast'

import { accountLabels } from './account-labels'
import { useAttachmentUrls } from './attachment-urls'
import { attachmentQueryKey, listAttachments } from './attachments-api'
import { AccountsSkeleton, BalanceSkeleton } from './balance-loading'
import { loadBalances } from './balances-api'
import { CapitalReport } from './capital-report'
import { useFinanceCatalog } from './catalog'
import type { CatalogTab, RenameListener } from './catalog-mutation'
import { CatalogPrototype } from './catalog-prototype'
import { type EditorState, OperationEditor } from './editor'
import { IncomeReport } from './income-report'
import { JournalTable, Metrics } from './journal'
import {
  asJournalRow,
  deleteOperation,
  financeKey,
  listOperations,
  loadFilterOptions,
  loadMonthlyReport,
  loadOperationTotals,
  moscowMinute,
} from './journal-api'
import { JournalToolbar } from './journal-toolbar'
import { FinanceLoading, JournalSkeleton, MetricsSkeleton } from './loading'
import type { Kind, Operation } from './model'
import { FinanceNavigation } from './navigation'
import { useFinanceOffline } from './offline-operations'
import { OperationsLayout } from './operations-layout'
import type { ReportBounds } from './reconciliation'
import { OfflineSaveError, saveJournalEntry } from './save-journal-entry'
import { ServerExport } from './server-export'
import { asOperationFilters, currentJournalFilters, filterCategories } from './server-filters'
import { MonthOperations, ServerReports } from './server-reports'
import { ServerTrips, tripsKey, useServerTripMode, useServerTrips } from './server-trips'
import { SourceRecovery } from './source-recovery'
import { StoredAttachments } from './stored-attachments'
import { useFinancePanel } from './use-finance-panel'

const Accounts = lazy(() => import('./accounts'))
const ServerBalance = lazy(() =>
  import('./server-balance').then((m) => ({ default: m.ServerBalance }))
)

function useRetryWaiting(error: unknown, updatedAt: number) {
  const wait = getRetryAfterMs(error) ?? 0
  const retryAt = wait > 0 ? updatedAt + wait : 0
  const [readyAt, setReadyAt] = useState(0)
  useEffect(() => {
    if (!retryAt) return
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      const remaining = retryAt - Date.now()
      if (remaining <= 0) {
        setReadyAt(retryAt)
        return
      }
      timer = setTimeout(tick, Math.min(remaining, 2_147_483_647))
    }
    timer = setTimeout(tick, 0)
    return () => clearTimeout(timer)
  }, [retryAt])
  return readyAt < retryAt
}

export function FinanceJournal() {
  const t = useTranslations('financePreview')
  const me = useCurrentUser()
  const retryWaiting = useRetryWaiting(me.error, me.errorUpdatedAt)
  const owner = queryOwner(me.data)
  if (owner) return <OwnedJournal key={owner.contextSession} owner={owner} />
  if (me.isPending || me.isFetching) return <FinanceLoading />
  return (
    <div className="space-y-2">
      <ApiErrorAlert
        error={me.error ?? new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)}
      />
      <Button variant="outline" disabled={retryWaiting} onClick={() => void me.refetch()}>
        {t('retryJournal')}
      </Button>
    </div>
  )
}

function OwnedJournal({ owner }: { owner: QueryOwner }) {
  const t = useTranslations('financePreview')
  const client = useQueryClient()
  const offline = useFinanceOffline(owner)
  const [panel, setPanel] = useFinancePanel()
  const [reportBounds, setReportBounds] = useState<ReportBounds>()
  const loadJournal = panel !== 'catalogPrototype'
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('categories')
  const [renameListener, setRenameListener] = useState<RenameListener>()
  const [returnPanel, setReturnPanel] = useState<typeof panel>()
  const [editor, setEditor] = useState<EditorState>()
  const catalog = useFinanceCatalog(owner, Boolean(editor))
  const [fileError, setFileError] = useState<unknown>()
  const [uploadedIds, setUploadedIds] = useState<string[]>([])
  const editedOperation = editor?.operation
  const editingAttachments = useQuery({
    queryKey: attachmentQueryKey(owner, editedOperation?.id ?? ''),
    enabled: Boolean(editedOperation),
    queryFn: ({ signal }) => listAttachments(owner, editedOperation!.id, signal),
    placeholderData: editedOperation?.storedFiles && { items: editedOperation.storedFiles },
  })
  const urls = useAttachmentUrls([], Boolean(editor))
  const [exporting, setExporting] = useState(false)
  const [filters, setFilters] = useState(currentJournalFilters)
  const search = asOperationFilters(filters)
  const operationsKey = [...financeKey(owner), 'operations'] as const
  const key = [...operationsKey, 'rows', search] as const
  const totalsQuery = useQuery({
    enabled: loadJournal,
    queryKey: [...operationsKey, 'totals', search],
    queryFn: ({ signal }) => loadOperationTotals(owner, search, signal),
  })
  const groups = useQuery({
    enabled: loadJournal,
    queryKey: [...operationsKey, 'monthly', search],
    queryFn: ({ signal }) => loadMonthlyReport(owner, search, signal),
  })
  const filterOptions = useQuery({
    enabled: loadJournal,
    queryKey: [...operationsKey, 'filter-options'],
    queryFn: ({ signal }) => loadFilterOptions(owner, signal),
  })
  const journal = useInfiniteQuery({
    enabled: loadJournal,
    queryKey: key,
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) => listOperations(owner, pageParam, signal, search),
    getNextPageParam: (last) => last.next,
  })
  const journalRetryWaiting = useRetryWaiting(journal.error, journal.errorUpdatedAt)
  const balanceResource = useQuery({
    enabled: loadJournal,
    queryKey: [...financeKey(owner), 'balances'],
    queryFn: ({ signal }) => loadBalances(owner, signal),
  })
  const accounts = balanceResource.data
    ? accountLabels(balanceResource.data, t('noAccountGroup'))
    : []
  const tripResource = useServerTrips(owner, loadJournal)
  const trips = tripResource.query.data?.items ?? []
  const mode = useServerTripMode(trips)
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async (command: { row: Operation; editing: boolean } | { id: string }) => {
      if (!('row' in command)) {
        await deleteOperation(owner, command.id)
        return
      }
      return saveJournalEntry(owner, command.row, command.editing)
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: (result, command, captured) => {
      if (!isCurrentQuerySession(client, captured)) return
      if (result?.local) {
        setEditor(undefined)
        toast.add({ type: 'success', title: t('offlineSaved') })
        offline.retry()
        return
      }
      const saved = result?.saved
      if (saved && 'row' in command && command.editing) {
        client.setQueryData<InfiniteData<FinanceOperationList>>(
          key,
          (previous) =>
            previous && {
              ...previous,
              pages: previous.pages.map((page) => ({
                ...page,
                items: page.items.map((row) =>
                  row.id === saved.id && row.occurredAt === saved.occurredAt ? saved : row
                ),
              })),
            }
        )
      }
      if (saved) void client.invalidateQueries({ queryKey: attachmentQueryKey(owner, saved.id) })
      setFileError(result?.error)
      if (result?.uploaded.length) setUploadedIds((prior) => [...prior, ...result.uploaded])
      if (result?.error && saved) setEditor({ kind: saved.kind, operation: asJournalRow(saved) })
      else setEditor(undefined)
      if (!result?.error)
        toast.add({ type: 'success', title: t('row' in command ? 'saved' : 'deleted') })
      void client.invalidateQueries({ queryKey: operationsKey })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'sources'] })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'tags'] })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'catalog'] })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'catalog-management'] })
      void client.invalidateQueries({ queryKey: tripsKey(owner) })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'comparison'] })
    },
  })
  const editorError = mutation.error ?? fileError ?? catalog.error
  const rows = journal.data?.pages.flatMap((page) => page.items.map(asJournalRow)) ?? []
  function open(kind: Kind, operation?: Operation, trip?: string, account?: string) {
    mutation.reset()
    setReturnPanel(undefined)
    setFileError(undefined)
    setUploadedIds([])
    setEditor({
      kind,
      operation,
      account,
      trip: kind === 'expense' && !operation ? (trip ?? mode.active?.id) : undefined,
      draftId: operation ? undefined : crypto.randomUUID(),
    })
  }
  return (
    <div className="space-y-4 max-sm:-mx-2">
      {offline.conflict && (
        <SourceRecovery
          key={offline.conflict.id}
          owner={owner}
          operation={offline.conflict}
          resolve={offline.resolve}
          disabled={offline.sending}
        />
      )}
      {offline.failed && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
          <p role="status">{t('offlineSyncError')}</p>
          <Button
            variant="outline"
            type="button"
            disabled={offline.sending}
            onClick={offline.retry}
          >
            {t('offlineSync')}
          </Button>
        </div>
      )}
      <section className="space-y-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-20">
        <h1 className="sr-only">{t('title')}</h1>
        {mode.notice}
        <Tabs
          value={panel === 'balance' ? 'accounts' : panel}
          onValueChange={(next) => {
            setReportBounds(undefined)
            setPanel(next)
          }}
          className="gap-4"
        >
          <FinanceNavigation live add={() => open('expense')} panel={panel} />
          <TabsContent value="catalogPrototype" className="space-y-4" keepMounted>
            {panel === 'catalogPrototype' && (
              <CatalogPrototype
                owner={owner}
                onBack={editor && returnPanel ? () => setPanel(returnPanel) : undefined}
                onRename={editor && returnPanel ? renameListener : undefined}
                initialTab={editor && returnPanel ? catalogTab : undefined}
              />
            )}
          </TabsContent>
          <TabsContent value="operations">
            <OperationsLayout
              add={() => open('expense')}
              metrics={
                <>
                  {totalsQuery.isError && <ApiErrorAlert error={totalsQuery.error} />}
                  {totalsQuery.isPending && <MetricsSkeleton />}
                  {totalsQuery.data && <Metrics exact={totalsQuery.data} />}
                </>
              }
              toolbar={
                <JournalToolbar
                  rows={rows}
                  accounts={accounts}
                  value={filters}
                  change={setFilters}
                  currentMonth={moscowMinute(new Date()).slice(0, 7)}
                  textSearch
                  tagOwner={owner}
                  categories={(kind) => filterCategories(filterOptions.data, kind)}
                  trips={trips}
                  reset={() => setFilters(currentJournalFilters())}
                  download={totalsQuery.data ? () => setExporting(true) : undefined}
                />
              }
            >
              {filterOptions.isError && <ApiErrorAlert error={filterOptions.error} />}
              {journal.isPending && <JournalSkeleton />}
              {journal.isError && <ApiErrorAlert error={journal.error} />}
              {journal.isError && (
                <Button
                  variant="outline"
                  className="self-start"
                  disabled={journalRetryWaiting || journal.isFetching}
                  onClick={() => void journal.refetch()}
                >
                  {t('retryJournal')}
                </Button>
              )}
              {journal.data && (
                <JournalTable
                  rows={rows}
                  accounts={accounts}
                  trips={trips}
                  group={Boolean(groups.data)}
                  tripGroups={groups.data?.trips}
                  attachmentOwner={owner}
                  filterTag={(id) => setFilters({ ...filters, tags: [id] })}
                  tripDetail={(trip, month) => (
                    <MonthOperations
                      owner={owner}
                      filters={filters}
                      filterTag={(id) => setFilters({ ...filters, tags: [id] })}
                      month={month}
                      accounts={accounts}
                      trips={trips}
                      edit={(row) => open(row.kind, row)}
                      tripId={trip.id}
                    />
                  )}
                  edit={(row) => open(row.kind, row)}
                />
              )}
              {!journal.isError && journal.hasNextPage && (
                <Button
                  variant="outline"
                  disabled={journal.isFetchingNextPage}
                  onClick={() => void journal.fetchNextPage()}
                >
                  {t('loadMoreJournal')}
                </Button>
              )}
            </OperationsLayout>
          </TabsContent>
          <TabsContent value="trips">
            <ServerTrips
              owner={owner}
              accounts={accounts}
              edit={(row) => open(row.kind, row)}
              openExpense={(id) => open('expense', undefined, id)}
              resource={tripResource}
              mode={mode}
            />
          </TabsContent>
          <TabsContent value="reports">
            <div className="space-y-4">
              <CapitalReport
                data={balanceResource.data}
                pending={balanceResource.isPending}
                error={balanceResource.error}
                retry={() => void balanceResource.refetch()}
              />
              <IncomeReport
                owner={owner}
                initialBounds={reportBounds}
                accountScopeVisibility={
                  accounts.some(({ includeInTotal }) => includeInTotal === false)
                    ? 'available'
                    : balanceResource.isPending
                      ? 'pending'
                      : 'hidden'
                }
                add={(kind) => open(kind)}
                renderFlow={(scope) => (
                  <ServerReports
                    scope={scope}
                    options={filterOptions.data}
                    owner={owner}
                    accounts={accounts}
                    trips={trips}
                    edit={(row) => open(row.kind, row)}
                  />
                )}
              />
            </div>
          </TabsContent>
          <TabsContent value="accounts">
            <Suspense fallback={panel === 'balance' ? <BalanceSkeleton /> : <AccountsSkeleton />}>
              {panel === 'balance' ? (
                <ServerBalance
                  details={(bounds) => {
                    setReportBounds(bounds)
                    setPanel('reports')
                  }}
                  owner={owner}
                  edit={(row) => open(row.kind, row)}
                />
              ) : (
                <Accounts
                  owner={owner}
                  open={(kind, id) => open(kind, undefined, undefined, id)}
                  edit={(row) => open(row.kind, row)}
                />
              )}
            </Suspense>
          </TabsContent>
        </Tabs>
      </section>
      {exporting && totalsQuery.data && (
        <ServerExport
          owner={owner}
          filters={filters}
          accounts={accounts}
          trips={trips}
          totals={totalsQuery.data}
          close={() => setExporting(false)}
        />
      )}
      {editor && (
        <OperationEditor
          state={editor}
          initialAt={moscowMinute(new Date())}
          serverFiles
          uploadedIds={uploadedIds}
          storedFileCount={editingAttachments.data?.items.length ?? 0}
          createAttachment={(file) => ({ ...urls.create(file), id: crypto.randomUUID(), file })}
          discardAttachment={urls.discard}
          storedAttachments={
            editor.operation && (
              <StoredAttachments
                owner={owner}
                operationId={editor.operation.id}
                initialFiles={editor.operation.storedFiles}
              />
            )
          }
          directoryMissing={!balanceResource.data}
          accounts={accounts.filter(
            (account) => !account.archived || account.id === editor.operation?.account
          )}
          trips={trips}
          owner={owner}
          recent={catalog.recent}
          suspended={panel === 'catalogPrototype'}
          openCatalog={(tab, renamed) => {
            setRenameListener(() => renamed)
            setCatalogTab(tab)
            setReturnPanel(panel)
            setPanel('catalogPrototype')
          }}
          toggleFavorite={catalog.toggleFavorite}
          close={() => setEditor(undefined)}
          save={(row) => mutation.mutate({ row, editing: Boolean(editor.operation) })}
          remove={(id) => mutation.mutate({ id })}
          pending={mutation.isPending}
          error={editorError instanceof OfflineSaveError ? undefined : editorError}
          localSaveError={editorError instanceof OfflineSaveError}
        />
      )}
    </div>
  )
}
