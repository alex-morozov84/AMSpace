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
import { type EditorState, OperationEditor } from './editor'
import { JournalTable } from './journal'
import {
  asJournalRow,
  deleteOperation,
  financeKey,
  listOperations,
  moscowMinute,
  saveOperation,
} from './journal-api'
import type { Kind, Operation } from './model'
import { FinanceQuickEntry } from './quick-entry'
import { ServerBalance } from './server-balance'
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
  const [editor, setEditor] = useState<EditorState>()
  const [fileError, setFileError] = useState<unknown>()
  const [uploadedIds, setUploadedIds] = useState<string[]>([])
  const urls = useAttachmentUrls([], Boolean(editor))
  const [showJournal, setShowJournal] = useState(false)
  const key = [...financeKey(owner), 'operations'] as const
  const journal = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) => listOperations(owner, pageParam, signal),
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
      const saved = await saveOperation(owner, command.row, command.editing)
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
      return { saved, error, uploaded }
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: (result, command, captured) => {
      if (!isCurrentQuerySession(client, captured)) return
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
      void client.invalidateQueries({ queryKey: key })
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
            <TabsTrigger value="balance">{t('balance')}</TabsTrigger>
          </TabsList>
          <TabsContent value="operations">
            <Card className="p-4 sm:p-6">
              <h2 className="text-lg font-semibold">{t('operations')}</h2>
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
              edit={(row) => open(row.kind, row)}
              openExpense={(id) => open('expense', undefined, id)}
              resource={tripResource}
              mode={mode}
            />
          </TabsContent>
          <TabsContent value="balance">
            <ServerBalance owner={owner} edit={(row) => open(row.kind, row)} />
          </TabsContent>
        </Tabs>
      </section>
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
          catalogs={{ expense: [], income: [], merchant: [] }}
          favorites={{ expense: [], income: [], merchant: [] }}
          toggleFavorite={() => undefined}
          close={() => setEditor(undefined)}
          save={(row) => mutation.mutate({ row, editing: Boolean(editor.operation) })}
          remove={(id) => mutation.mutate({ id })}
          pending={mutation.isPending}
          error={mutation.error ?? fileError}
        />
      )}
    </div>
  )
}
