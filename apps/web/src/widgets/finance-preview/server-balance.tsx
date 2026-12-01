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
  if (!query.data) return <Skeleton className="h-24 w-full" />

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
