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

import { BalancePanel } from './balance'
import { BalanceSkeleton } from './balance-loading'
import { loadBalances, saveAccount, saveAccountGroup, savePoint } from './balances-api'
import { financeKey, moscowMinute } from './journal-api'
import type { Account, AccountGroup, Operation, Point } from './model'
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
  })

  const save = useMutation({
    mutationFn: async (
      command: { account: Account } | { group: AccountGroup } | { point: Point }
    ) => {
      const captured = captureQuerySession(client)
      const group = 'group' in command ? await saveAccountGroup(owner, command.group) : undefined
      if ('account' in command) await saveAccount(owner, command.account)
      if ('point' in command) await savePoint(owner, command.point)
      if (!isCurrentQuerySession(client, captured)) {
        throw new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)
      }
      return group
    },
    onSuccess: (group, command) => {
      if (group) {
        client.setQueryData<typeof query.data>(
          key,
          (previous) =>
            previous && {
              ...previous,
              groups: [...(previous.groups ?? []).filter(({ id }) => id !== group.id), group],
            }
        )
      }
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
  if (!query.data) return <BalanceSkeleton />

  const accounts = query.data.accounts
  const points: Point[] = query.data.snapshots.map((point) => ({
    id: point.id,
    at: moscowMinute(new Date(point.capturedAt)),
    instant: point.capturedAt,
    note: point.note ?? undefined,
    balances: Object.fromEntries(
      point.balances.map(({ accountId, amountMinor }) => [accountId, amountMinor])
    ),
    accountGroups: Object.fromEntries(
      point.balances.map(({ accountId, groupId }) => [accountId, groupId ?? null])
    ),
  }))

  return (
    <BalancePanel
      points={points}
      accounts={accounts}
      groups={query.data.groups}
      rows={[]}
      trips={[]}
      edit={edit}
      saveAccount={async (account) => {
        await save.mutateAsync({ account })
      }}
      saveGroup={async (group) => {
        await save.mutateAsync({ group })
      }}
      savePoint={async (point) => {
        await save.mutateAsync({ point })
      }}
      initialAt={moscowMinute(new Date())}
      comparison={
        <ServerComparison owner={owner} points={points} accounts={accounts} edit={edit} />
      }
    />
  )
}
