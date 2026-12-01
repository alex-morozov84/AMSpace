import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { type FinanceOperationList, financeTripListSchema, financeTripSchema } from '@amcore/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import { ClientErrorCode, ClientStateError } from '@/shared/api/error-codes'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { exactMoney } from './exact-money'
import { JournalTable } from './journal'
import {
  asJournalRow,
  financeKey,
  listOperations,
  moscowMinute,
  sessionHeaders,
} from './journal-api'
import type { Account, Operation, Trip } from './model'
import { useStoredFileDownload } from './stored-file-download'
import { TripModeNotice, useTripMode } from './trip-mode'
import { TripsPanel } from './trips'

const path = '/finance/trips'
export const tripsKey = (owner: QueryOwner) => [...financeKey(owner), 'trips'] as const

export function useServerTrips(owner: QueryOwner) {
  const client = useQueryClient()
  const key = tripsKey(owner)
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      financeTripListSchema.parse(
        await apiClient.get(path, { signal, headers: sessionHeaders(owner) })
      ),
    retry: false,
  })
  const save = useMutation({
    mutationFn: async (trip: Trip) => {
      const session = captureQuerySession(client)
      const created = financeTripSchema.parse(
        await apiClient.put(
          path,
          { ...trip, note: trip.note ?? '' },
          { headers: sessionHeaders(owner) }
        )
      )
      if (!isCurrentQuerySession(client, session)) {
        throw new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)
      }
      client.setQueryData<typeof query.data>(key, (previous) => ({
        items: [
          ...(previous?.items.filter(({ id }) => id !== created.id) ?? []),
          {
            ...created,
            expenseMinor: previous?.items.find(({ id }) => id === created.id)?.expenseMinor ?? '0',
          },
        ],
      }))
      void client.invalidateQueries({ queryKey: key })
    },
  })
  return { query, save: save.mutateAsync }
}

export function useServerTripMode(trips: Trip[]) {
  const { activeId, ready, setActive } = useTripMode('journal')
  const [dismissed, setDismissed] = useState('')
  const today = moscowMinute(new Date()).slice(0, 10)
  const active = trips.find(({ id }) => id === activeId)
  const ongoing = trips.filter(({ start, end }) => start <= today && today <= end)
  const suggested =
    ready && ongoing.length === 1 && ongoing[0]?.id !== dismissed ? ongoing[0] : undefined
  function change(id: string) {
    if (!id && activeId) setDismissed(activeId)
    setActive(id)
  }
  const notice = (
    <TripModeNotice
      active={active}
      expired={Boolean(active && active.end < today)}
      suggested={suggested}
      change={change}
    />
  )
  return { active, change, ready, notice }
}

type Props = {
  owner: QueryOwner
  accounts: Account[]
  edit: (row: Operation) => void
  openExpense: (id: string) => void
  resource: ReturnType<typeof useServerTrips>
  mode: ReturnType<typeof useServerTripMode>
}

export function ServerTrips({ owner, accounts, edit, openExpense, resource, mode }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const { query, save } = resource
  if (query.isError)
    return (
      <div className="space-y-2">
        <ApiErrorAlert error={query.error} />
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t('retryJournal')}
        </Button>
      </div>
    )
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const trips = query.data.items
  return (
    <TripsPanel
      rows={[]}
      accounts={accounts}
      trips={trips}
      edit={edit}
      addTrip={save}
      openExpense={openExpense}
      activeTrip={mode.active?.id}
      changeTripMode={mode.change}
      tripModeReady={mode.ready}
      total={(trip) =>
        exactMoney(BigInt(trips.find(({ id }) => id === trip.id)?.expenseMinor ?? '0'), locale)
      }
      detail={(trip) => (
        <TripOperations key={trip.id} owner={owner} trip={trip} edit={edit} accounts={accounts} />
      )}
    />
  )
}

function TripOperations({
  owner,
  trip,
  edit,
  accounts,
}: {
  owner: QueryOwner
  trip: Trip
  edit: Props['edit']
  accounts: Account[]
}) {
  const t = useTranslations('financePreview')
  const openStoredFile = useStoredFileDownload(owner)
  const query = useInfiniteQuery({
    queryKey: [...tripsKey(owner), 'operations', trip.id],
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) =>
      listOperations(owner, pageParam, signal, { tripId: trip.id }),
    getNextPageParam: (last) => last.next,
    retry: false,
  })
  if (query.isError) return <ApiErrorAlert error={query.error} />
  if (!query.data) return <Skeleton className="h-16 w-full" />
  return (
    <>
      <JournalTable
        rows={query.data.pages.flatMap(({ items }) => items.map(asJournalRow))}
        accounts={accounts}
        trips={[trip]}
        openStoredFile={openStoredFile}
        edit={edit}
      />
      {query.hasNextPage && (
        <Button
          variant="outline"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {t('loadMoreJournal')}
        </Button>
      )}
    </>
  )
}
