import { useTranslations } from 'next-intl'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon } from 'lucide-react'

import { ClientErrorCode, ClientStateError } from '@/shared/api/error-codes'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'

import { accountLabels, ungroupedName } from './account-labels'
import { BalancePanel } from './balance'
import { BalanceSkeleton } from './balance-loading'
import { loadBalances, savePoint } from './balances-api'
import { financeKey, moscowMinute } from './journal-api'
import type { Operation, Point } from './model'
import type { ReportBounds } from './reconciliation'
import { Reconciliation } from './reconciliation-panel'
import { navigateFinancePanel } from './use-finance-panel'
export function ServerBalance({
  owner,
  edit,
  details,
}: {
  details: (range: ReportBounds) => void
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
    mutationFn: async (point: Point) => {
      const captured = captureQuerySession(client)
      await savePoint(owner, point)
      if (!isCurrentQuerySession(client, captured))
        throw new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: key })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'comparison'] })
    },
  })

  if (query.isError && !query.data)
    return (
      <div className="space-y-2">
        <ApiErrorAlert error={query.error} />
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t('retryJournal')}
        </Button>
      </div>
    )
  if (!query.data) return <BalanceSkeleton />

  const data = query.data
  const accounts = accountLabels(data, t('noAccountGroup'))
  const groups = [...query.data.groups]
  groups.splice(query.data.ungroupedAt, 0, {
    id: '',
    name: ungroupedName(query.data, t('noAccountGroup')),
  })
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
    <>
      {query.isError && <ApiErrorAlert error={query.error} />}
      <Button
        variant="ghost"
        className="-ms-3 mb-2 min-h-11"
        onClick={() => navigateFinancePanel('accounts')}
      >
        <ArrowLeftIcon aria-hidden="true" />
        {t('directory.back')}
      </Button>
      <BalancePanel
        owner={owner}
        points={points}
        accounts={query.data.accounts}
        groups={groups}
        rows={[]}
        trips={[]}
        edit={edit}
        savePoint={async (point) => {
          await save.mutateAsync(point)
        }}
        comparison={(add) => (
          <Reconciliation
            data={data}
            add={add}
            details={details}
            groups={groups}
            owner={owner}
            points={points}
            accounts={accounts}
            edit={edit}
          />
        )}
      />
    </>
  )
}
