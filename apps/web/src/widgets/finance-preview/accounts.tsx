import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type {
  AccountChange,
  AccountDirectory,
  FinanceAccountGroup,
  ManagedAccount,
} from '@amcore/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownUpIcon, FolderPlusIcon, PencilIcon, PlusIcon, ScaleIcon } from 'lucide-react'

import { ClientErrorCode, ClientStateError } from '@/shared/api/error-codes'
import { captureQuerySession, isCurrentQuerySession } from '@/shared/api/query-session'
import { cn } from '@/shared/lib/utils'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Disclosure } from '@/shared/ui/disclosure'
import { toast } from '@/shared/ui/toast'

import { type AccountActions, AccountDetail } from './account-detail'
import { AccountEditor } from './account-editor'
import { AccountOrder, blocks } from './account-order'
import { AccountSummary, groupFact, latestFacts } from './account-summary'
import { AccountsSkeleton } from './balance-loading'
import { changeAccounts, loadBalances } from './balances-api'
import { ChangeError, GroupEditor } from './directory-change'
import { exactMoney } from './exact-money'
import { financeKey } from './journal-api'
import { navigateFinancePanel } from './use-finance-panel'

import 'client-only'

type Modal = { data: AccountDirectory } & (
  | { kind: 'account'; item?: ManagedAccount }
  | { kind: 'group'; group: FinanceAccountGroup }
  | { kind: 'order' }
  | { kind: 'archive'; item: ManagedAccount }
)

function useFold(key: string) {
  const [closed, setClosed] = useState<string[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
    } catch {
      return []
    }
  })
  return (id: string) => ({
    open: !closed.includes(id),
    onToggle: (event: React.ToggleEvent<HTMLDetailsElement>) => {
      const open = event.currentTarget.open
      if (open === !closed.includes(id)) return
      const next = open ? closed.filter((value) => value !== id) : [...closed, id]
      setClosed(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* Keep the in-memory preference. */
      }
    },
  })
}

export default function Accounts(actions: AccountActions) {
  const { owner } = actions
  const c = useTranslations('financePreview')
  const locale = useLocale()
  const client = useQueryClient()
  const key = [...financeKey(owner), 'balances']
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => loadBalances(owner, signal) })
  const [modal, setModal] = useState<Modal>()
  const [selected, setSelected] = useState<string>()
  const fold = useFold('amspace:accounts:collapsed:' + owner.userId)
  const mutation = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (command: AccountChange) => {
      const session = captureQuerySession(client)
      const result = await changeAccounts(owner, command)
      if (!isCurrentQuerySession(client, session))
        throw new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)
      return result
    },
    onSuccess: async (result, { change }) => {
      await client.cancelQueries({ queryKey: key })
      client.setQueryData(key, result)
      setModal(undefined)
      if ('account' in change) setSelected(change.account.archived ? undefined : change.account.id)
      toast.add({
        type: 'success',
        title: c(
          'account' in change
            ? 'accountSaved'
            : 'group' in change
              ? 'directory.groupSaved'
              : 'directory.orderSaved'
        ),
      })
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key })
    },
  })
  if (!query.data)
    return query.isError ? (
      <>
        <ApiErrorAlert error={query.error} />
        <Button onClick={() => void query.refetch()}>{c('retryJournal')}</Button>
      </>
    ) : (
      <AccountsSkeleton />
    )
  const data = query.data
  const item = data.accounts.find((row) => row.id === selected)
  const groups = blocks(data, c('noAccountGroup'))
  const facts = latestFacts(data)
  const archived = data.accounts.filter((row) => row.archived)
  const close = () => {
    mutation.reset()
    setModal(undefined)
  }
  const props = {
    close,
    busy: mutation.isPending,
    error: mutation.error,
    save: (change: AccountChange['change']) => {
      if (modal && !mutation.isPending) mutation.mutate({ revision: modal.data.revision, change })
    },
  }
  function row(account: ManagedAccount) {
    return (
      <Button
        key={account.id}
        className="h-auto min-h-16 w-full min-w-0 justify-start gap-3 whitespace-normal"
        variant={account.id === selected ? 'selection-soft' : 'ghost'}
        aria-pressed={account.id === selected}
        onClick={() => setSelected(account.id)}
      >
        <AccountSummary
          item={
            account.archived
              ? {
                  ...account,
                  name: [groups.find((g) => g.id === account.groupId)?.name, account.name].join(
                    ' / '
                  ),
                }
              : account
          }
          fact={facts.get(account.id)}
        />
      </Button>
    )
  }
  return (
    <div className="space-y-4">
      <div
        className={cn('flex flex-wrap items-center justify-between gap-2', item && 'max-lg:hidden')}
      >
        <h2 className="text-xl font-semibold">{c('accounts')}</h2>
        <Button className="min-h-11" onClick={() => setModal({ kind: 'account', data })}>
          <PlusIcon aria-hidden="true" />
          {c('addAccount')}
        </Button>
      </div>
      {query.isError && <ApiErrorAlert error={query.error} />}
      <div className={cn('grid items-start gap-4', item && 'lg:grid-cols-2')}>
        <div className={cn('grid min-w-0 gap-3', item && 'max-lg:hidden')}>
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              variant="outline"
              onClick={() =>
                setModal({ kind: 'group', group: { id: crypto.randomUUID(), name: '' }, data })
              }
            >
              <FolderPlusIcon aria-hidden="true" />
              {c('addAccountGroup')}
            </Button>
            {(groups.length > 1 || groups.some((group) => group.items.length > 1)) && (
              <Button
                className="min-h-11"
                variant="outline"
                onClick={() => setModal({ kind: 'order', data })}
              >
                <ArrowDownUpIcon aria-hidden="true" />
                {c('directory.sort')}
              </Button>
            )}
            <Button
              className="min-h-11"
              variant="outline"
              onClick={() => navigateFinancePanel('balance', true)}
            >
              <ScaleIcon aria-hidden="true" />
              {c('directory.reconcile')}
            </Button>
          </div>
          {!data.accounts.length ? (
            <Card className="p-5 text-sm text-muted-foreground">{c('directory.empty')}</Card>
          ) : (
            <p className="text-sm text-muted-foreground">{c('directory.latest')}</p>
          )}
          {groups.map((group) => {
            if (!group.id && !group.items.length) return null
            const total = groupFact(group.items, facts)
            const id = group.id ?? 'none'
            return (
              <Card key={id} className="relative min-w-0 gap-0 p-3">
                <Disclosure
                  animated
                  {...fold(id)}
                  className={cn('min-w-0 [&>summary]:min-h-11', group.id && '[&>summary]:pe-12')}
                  label={
                    <>
                      <span className="flex-1 font-semibold break-words text-foreground">
                        {group.name}
                      </span>
                      {total !== undefined && (
                        <span className="max-w-1/2 font-semibold wrap-anywhere text-foreground tabular-nums">
                          {exactMoney(total, locale)}
                        </span>
                      )}
                    </>
                  }
                >
                  {group.items.length ? (
                    group.items.map(row)
                  ) : (
                    <p className="text-sm text-muted-foreground">{c('directory.emptyGroup')}</p>
                  )}
                </Disclosure>
                {group.id && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute end-3 top-3 size-11"
                    aria-label={c('directory.changeGroup') + ' / ' + group.name}
                    onClick={() =>
                      setModal({ kind: 'group', data, group: { id: id, name: group.name } })
                    }
                  >
                    <PencilIcon aria-hidden="true" />
                  </Button>
                )}
              </Card>
            )
          })}
          {archived.length > 0 && (
            <Card className="p-3">
              <Disclosure animated label={c('archived') + ' / ' + archived.length}>
                {archived.map(row)}
              </Disclosure>
            </Card>
          )}
        </div>
        {item && (
          <AccountDetail
            {...actions}
            key={item.id}
            group={groups.find((group) => group.id === item.groupId)?.name ?? c('noAccountGroup')}
            item={item}
            facts={facts}
            back={() => setSelected(undefined)}
            change={() => setModal({ kind: 'account', data, item })}
            archive={() => setModal({ kind: 'archive', data, item })}
          />
        )}
      </div>
      {modal?.kind === 'account' && (
        <AccountEditor {...props} data={modal.data} original={modal.item} />
      )}
      {modal?.kind === 'group' && <GroupEditor {...props} data={modal.data} group={modal.group} />}
      {modal?.kind === 'order' && <AccountOrder {...props} data={modal.data} />}
      {modal?.kind === 'archive' && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !props.busy) close()
          }}
        >
          <DialogContent closeLabel={c('close')}>
            <DialogTitle className="pe-8 break-words">{modal.item.name}</DialogTitle>
            <DialogDescription>
              {c(modal.item.archived ? 'accountHint' : 'directory.archiveHint')}
            </DialogDescription>
            <ChangeError error={props.error} />
            <DialogFooter>
              <Button variant="outline" onClick={close} disabled={props.busy}>
                {c('cancel')}
              </Button>
              <Button
                disabled={props.busy}
                onClick={() =>
                  props.save({ account: { ...modal.item, archived: !modal.item.archived } })
                }
              >
                {c(modal.item.archived ? 'restore' : 'archive')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
