'use client'

import { useState } from 'react'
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
import { ApiNetworkError } from '@/shared/api'
import { ClientErrorCode, ClientStateError } from '@/shared/api/error-codes'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
  queryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { toast } from '@/shared/ui/toast'

import { useAttachmentUrls } from './attachment-urls'
import { attachmentQueryKey, uploadAttachment } from './attachments-api'
import { loadBalances } from './balances-api'
import { useFinanceCatalog } from './catalog'
import { type EditorState, OperationEditor } from './editor'
import { FilterBar } from './filters'
import { JournalTable, Metrics } from './journal'
import {
  asJournalRow,
  deleteOperation,
  financeKey,
  listOperations,
  loadFilterOptions,
  loadOperationTotals,
  moscowMinute,
  saveOperation,
} from './journal-api'
import type { Kind, Operation } from './model'
import { persistOfflineOperation, useFinanceOffline } from './offline-operations'
import { FinanceQuickEntry } from './quick-entry'
import { ServerBalance } from './server-balance'
import { ServerExport } from './server-export'
import { asOperationFilters, currentJournalFilters, filterCategories } from './server-filters'
import { ServerReports } from './server-reports'
import { ServerTrips, tripsKey, useServerTripMode, useServerTrips } from './server-trips'
import { StoredAttachments } from './stored-attachments'

export function FinanceJournal() {
  const me = useCurrentUser()
  const owner = queryOwner(me.data)
  if (owner) return <OwnedJournal key={owner.contextSession} owner={owner} />
  if (me.isPending) return <Skeleton className="h-20 w-full" />
  return (
    <ApiErrorAlert
      error={me.error ?? new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)}
    />
  )
}

function OwnedJournal({ owner }: { owner: QueryOwner }) {
  const t = useTranslations('financePreview')
  const client = useQueryClient()
  const offline = useFinanceOffline(owner)
  const catalog = useFinanceCatalog(owner)
  const [editor, setEditor] = useState<EditorState>()
  const [fileError, setFileError] = useState<unknown>()
  const [uploadedIds, setUploadedIds] = useState<string[]>([])
  const urls = useAttachmentUrls([], Boolean(editor))
  const [showJournal, setShowJournal] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [filters, setFilters] = useState(currentJournalFilters)
  const search = asOperationFilters(filters)
  const operationsKey = [...financeKey(owner), 'operations'] as const
  const key = [...operationsKey, 'rows', search] as const
  const totalsQuery = useQuery({
    queryKey: [...operationsKey, 'totals', search],
    queryFn: ({ signal }) => loadOperationTotals(owner, search, signal),
    retry: false,
  })
  const filterOptions = useQuery({
    queryKey: [...operationsKey, 'filter-options'],
    queryFn: ({ signal }) => loadFilterOptions(owner, signal),
    retry: false,
  })
  const journal = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) => listOperations(owner, pageParam, signal, search),
    getNextPageParam: (last) => last.next,
    retry: false,
  })
  const balanceResource = useQuery({
    queryKey: [...financeKey(owner), 'balances'],
    queryFn: ({ signal }) => loadBalances(owner, signal),
    retry: false,
  })
  const accounts = balanceResource.data?.accounts ?? []
  const tripResource = useServerTrips(owner)
  const trips = tripResource.query.data?.items ?? []
  const mode = useServerTripMode(trips)
  const mutation = useMutation({
    mutationFn: async (command: { row: Operation; editing: boolean } | { id: string }) => {
      if (!('row' in command)) {
        await deleteOperation(owner, command.id)
        return
      }
      let saved
      try {
        saved = await saveOperation(owner, command.row, command.editing)
      } catch (error) {
        if (command.editing || !(error instanceof ApiNetworkError)) throw error
        await persistOfflineOperation(owner, command.row)
        return { local: true as const }
      }
      let error: unknown
      const uploaded: string[] = []
      for (const attachment of command.row.files) {
        if (!attachment.file || !attachment.id) continue
        try {
          await uploadAttachment(owner, saved.id, attachment.id, attachment.file)
          uploaded.push(attachment.id)
        } catch (failure) {
          error ??= failure
        }
      }
      if (!command.editing && error instanceof ApiNetworkError) {
        await persistOfflineOperation(
          owner,
          {
            ...command.row,
            files: command.row.files.filter(({ id }) => !id || !uploaded.includes(id)),
          },
          true
        )
        return { local: true as const }
      }
      return { saved, error, uploaded }
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: (result, command, captured) => {
      if (!isCurrentQuerySession(client, captured)) return
      if (result && 'local' in result && result.local) {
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
      toast.add({ type: 'success', title: t('row' in command ? 'saved' : 'deleted') })
      void client.invalidateQueries({ queryKey: operationsKey })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'catalog'] })
      void client.invalidateQueries({ queryKey: tripsKey(owner) })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'comparison'] })
    },
  })
  const rows = journal.data?.pages.flatMap((page) => page.items.map(asJournalRow)) ?? []
  function open(kind: Kind, operation?: Operation, trip?: string) {
    mutation.reset()
    setFileError(undefined)
    setUploadedIds([])
    setEditor({
      kind,
      operation,
      trip: kind === 'expense' && !operation ? (trip ?? mode.active?.id) : undefined,
      draftId: operation ? undefined : crypto.randomUUID(),
    })
  }
  return (
    <div className="finance-preview space-y-4 max-sm:-mx-2">
      {(offline.pending > 0 || offline.failed) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
          <p role="status">
            {t(offline.failed ? 'offlineSyncError' : 'offlinePending')} · {offline.pending}
          </p>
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
      {!showJournal && (
        <FinanceQuickEntry open={open} showMenu={() => setShowJournal(true)} notice={mode.notice} />
      )}
      <section className={showJournal ? 'space-y-4' : 'hidden space-y-4 sm:block'}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
          <div className="ms-auto flex gap-2">
            <Button className="finance-preview-action max-sm:h-12" onClick={() => open('expense')}>
              {t('expense')}
            </Button>
            <Button variant="outline" className="max-sm:h-12" onClick={() => open('income')}>
              {t('income')}
            </Button>
          </div>
        </header>
        {mode.notice}
        <Tabs defaultValue="operations" className="gap-4">
          <TabsList aria-label={t('title')}>
            <TabsTrigger value="operations">{t('operations')}</TabsTrigger>
            <TabsTrigger value="trips">{t('trips')}</TabsTrigger>
            <TabsTrigger value="reports">{t('reports')}</TabsTrigger>
            <TabsTrigger value="balance">{t('balance')}</TabsTrigger>
          </TabsList>
          <TabsContent value="operations" className="space-y-4">
            {totalsQuery.isError && <ApiErrorAlert error={totalsQuery.error} />}
            {totalsQuery.data && <Metrics exact={totalsQuery.data} />}
            <Card className="p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{t('operations')}</h2>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={() => setFilters(currentJournalFilters())}>
                    {t('resetFilters')}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!totalsQuery.data}
                    onClick={() => setExporting(true)}
                  >
                    {t('export')}
                  </Button>
                </div>
              </div>
              {filterOptions.isError && <ApiErrorAlert error={filterOptions.error} />}
              <FilterBar
                rows={rows}
                accounts={accounts}
                value={filters}
                change={setFilters}
                currentMonth={moscowMinute(new Date()).slice(0, 7)}
                availableCategories={filterCategories(filterOptions.data, filters.kind)}
                trips={trips}
              />
              {journal.isPending && <Skeleton className="h-16 w-full" />}
              {journal.isError && <ApiErrorAlert error={journal.error} />}
              {journal.isError && (
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={() => void journal.refetch()}
                >
                  {t('retryJournal')}
                </Button>
              )}
              {!journal.isError && journal.data && (
                <JournalTable
                  rows={rows}
                  accounts={accounts}
                  trips={trips}
                  group={!journal.hasNextPage}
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
            </Card>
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
            <ServerReports
              owner={owner}
              accounts={accounts}
              trips={trips}
              options={filterOptions.data}
              edit={(row) => open(row.kind, row)}
            />
          </TabsContent>
          <TabsContent value="balance">
            <ServerBalance owner={owner} edit={(row) => open(row.kind, row)} />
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
          createAttachment={(file) => ({ ...urls.create(file), id: crypto.randomUUID(), file })}
          discardAttachment={urls.discard}
          storedAttachments={
            editor.operation && (
              <StoredAttachments owner={owner} operationId={editor.operation.id} />
            )
          }
          accounts={accounts.filter(
            (account) => !account.archived || account.id === editor.operation?.account
          )}
          trips={trips}
          catalogs={catalog.catalogs}
          favorites={catalog.favorites}
          toggleFavorite={catalog.toggleFavorite}
          close={() => setEditor(undefined)}
          save={(row) => mutation.mutate({ row, editing: Boolean(editor.operation) })}
          remove={(id) => mutation.mutate({ id })}
          pending={mutation.isPending}
          error={mutation.error ?? fileError ?? catalog.error}
        />
      )}
    </div>
  )
}
