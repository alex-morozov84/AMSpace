import { useTranslations } from 'next-intl'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ClientErrorCode, ClientStateError } from '@/shared/api/error-codes'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

import { BalancePanel } from './balance'
import { loadBalances, saveAccount, savePoint } from './balances-api'
import { financeKey, moscowMinute } from './journal-api'
import type { Account, Operation, Point } from './model'
import { ServerComparison } from './server-comparison'

export function ServerBalance({
  owner,
  edit,
}: {
  owner: QueryOwner
  edit: (row: Operation) => void
}) {
  const t = useTranslations('financePreview')
  const client = useQueryClient()
  const key = [...financeKey(owner), 'balances'] as const
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => loadBalances(owner, signal),
    retry: false,
  })

  const save = useMutation({
    mutationFn: async (command: { account: Account } | { point: Point }) => {
      const captured = captureQuerySession(client)
      if ('account' in command) await saveAccount(owner, command.account)
      else await savePoint(owner, command.point)
      if (!isCurrentQuerySession(client, captured)) {
        throw new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)
      }
    },
    onSuccess: (_value, command) => {
      void client.invalidateQueries({ queryKey: key })
      if ('point' in command) {
        void client.invalidateQueries({ queryKey: [...financeKey(owner), 'comparison'] })
      }
    },
  })

  if (query.isError)
    return (
      <div className="space-y-2">
        <ApiErrorAlert error={query.error} />
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t('retryJournal')}
        </Button>
      </div>
    )
  if (!query.data)
    return (
      <div aria-hidden="true" className="space-y-4">
        <Card className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Skeleton className="h-7 w-32" />
            <div className="grid w-full gap-2 sm:flex sm:w-auto">
              <Skeleton className="h-11 sm:h-8 sm:w-24" />
              <Skeleton className="h-11 sm:h-8 sm:w-32" />
            </div>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <Skeleton className="h-8" />
            <Skeleton className="h-8" />
          </div>
        </Card>
        <Card className="p-4 sm:p-6">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-40" />
        </Card>
        <Card className="p-4 sm:p-6">
          <Skeleton className="h-7 w-24" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-8" />
            <Skeleton className="h-8" />
          </div>
        </Card>
      </div>
    )

  const accounts = query.data.accounts
  const points: Point[] = query.data.snapshots.map((point) => ({
    id: point.id,
    at: moscowMinute(new Date(point.capturedAt)),
    instant: point.capturedAt,
    note: point.note ?? undefined,
    balances: Object.fromEntries(
      point.balances.map(({ accountId, amountMinor }) => [accountId, amountMinor])
    ),
  }))

  return (
    <BalancePanel
      points={points}
      accounts={accounts}
      rows={[]}
      trips={[]}
      edit={edit}
      saveAccount={(account) => save.mutateAsync({ account })}
      savePoint={(point) => save.mutateAsync({ point })}
      initialAt={moscowMinute(new Date())}
      comparison={
        <ServerComparison owner={owner} points={points} accounts={accounts} edit={edit} />
      }
    />
  )
}
