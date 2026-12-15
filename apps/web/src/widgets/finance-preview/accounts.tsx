import { lazy, Suspense, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type {
  AccountChange,
  AccountDirectory,
  FinanceAccountGroup,
  ManagedAccount,
} from '@amcore/shared'
import { Collapsible } from '@base-ui/react/collapsible'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownUpIcon,
  ChevronDownIcon,
  FolderPlusIcon,
  PencilIcon,
  PlusIcon,
  ScaleIcon,
  StarIcon,
} from 'lucide-react'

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
import { blocks } from './account-labels'
import { AccountSummary, groupFact, latestFacts } from './account-summary'
import { BalanceEstimate } from './balance-estimate'
import { AccountsSkeleton } from './balance-loading'
import { changeAccounts, loadBalances } from './balances-api'
import { ChangeError, GroupEditor } from './directory-change'
import { exactMoney } from './exact-money'
import { financeKey } from './journal-api'
import { navigateFinancePanel } from './use-finance-panel'

import 'client-only'

const AccountOrder = lazy(() => import('./account-order'))

type Modal = { data: AccountDirectory } & (
  | { kind: 'account'; item?: ManagedAccount; initialGroup?: string | null }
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
    onOpenChange: (open: boolean) => {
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
    mutationFn: async (command: AccountChange & { quick?: boolean }) => {
      const session = captureQuerySession(client)
      const result = await changeAccounts(owner, {
        revision: command.revision,
        change: command.change,
      })
      if (!isCurrentQuerySession(client, session))
        throw new ClientStateError(ClientErrorCode.AUTH_CONTINUATION_CHANGED)
      return result
    },
    onSuccess: async (result, { change, quick }) => {
      await client.cancelQueries({ queryKey: key })
      client.setQueryData(key, result)
      if ('account' in change) {
        void client.invalidateQueries({ queryKey: [...financeKey(owner), 'comparison'] })
        void client.invalidateQueries({ queryKey: [...financeKey(owner), 'operations'] })
      }
      if (quick) return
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
  const current = data.accounts.filter((a) => !a.archived)
  const common = groupFact(current, facts) !== undefined ? facts.get(current[0]!.id)?.at : undefined
  const visible = groups.filter((group) => group.id || group.items.length)
  const sortable = visible.length > 1 || visible.some((group) => group.items.length > 1)
  if (modal?.kind === 'order')
    return (
      <Suspense fallback={<AccountsSkeleton />}>
        <AccountOrder {...props} data={modal.data} />
      </Suspense>
    )
  function row(account: ManagedAccount) {
    return (
      <div key={account.id} className="relative">
        {!account.archived && (
          <Button
            type="button"
            className="absolute start-0 top-1/2 z-10 size-11 -translate-y-1/2 text-muted-foreground"
            size="icon"
            variant="ghost"
            disabled={mutation.isPending}
            aria-pressed={!!account.favorite}
            aria-label={c('favorite', {
              name: [groups.find((g) => g.id === account.groupId)?.name, account.name]
                .filter(Boolean)
                .join(' / '),
            })}
            title={c('favorite', { name: account.name })}
            onClick={() =>
              mutation.mutate({
                quick: true,
                revision: data.revision,
                change: { account: { ...account, favorite: !account.favorite } },
              })
            }
          >
            <StarIcon
              className={account.favorite ? 'fill-current text-primary' : ''}
              aria-hidden="true"
            />
          </Button>
        )}
        <Button
          className={cn(
            'h-auto min-h-16 w-full min-w-0 justify-start gap-2 rounded-none px-3 py-2.5 whitespace-normal sm:gap-3 sm:px-5 focus-visible:ring-inset',
            !account.archived && 'ps-11 sm:ps-12'
          )}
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
            compact={!!common && !account.archived}
            fact={facts.get(account.id)}
          />
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-1 max-[340px]:[&_button]:text-[0.8125rem]',
          item && 'max-lg:hidden'
        )}
      >
        <div className="flex items-center gap-1 max-[340px]:gap-0">
          <Button
            variant="ghost"
            className="min-h-11 max-sm:px-1.5 max-[340px]:px-1"
            title={c('directory.reconcile')}
            onClick={() => navigateFinancePanel('balance', true)}
          >
            <ScaleIcon aria-hidden="true" className="max-[380px]:hidden" />
            <span>{c('directory.shortReconcile')}</span>
          </Button>
          {sortable && (
            <Button
              variant="ghost"
              className="min-h-11 max-sm:px-1.5 max-[340px]:px-1"
              aria-label={c('directory.sort')}
              title={c('directory.sort')}
              onClick={() => setModal({ kind: 'order', data })}
            >
              <ArrowDownUpIcon aria-hidden="true" className="max-[380px]:hidden" />
              <span className="sm:hidden">{c('directory.shortOrder')}</span>
              <span className="max-sm:hidden">{c('directory.sort')}</span>
            </Button>
          )}
        </div>
        <div className="flex gap-2 max-[380px]:gap-1">
          <Button
            variant="outline"
            className="min-h-11 max-sm:px-2 max-[380px]:px-1.5"
            title={c('addAccountGroup')}
            onClick={() =>
              setModal({ kind: 'group', group: { id: crypto.randomUUID(), name: '' }, data })
            }
          >
            <FolderPlusIcon aria-hidden="true" />
            <span className="sm:hidden">
              {c('directory.shortGroup')}
              <span className="sr-only">
                {' / '}
                {c('addAccountGroup')}
              </span>
            </span>
            <span className="max-sm:hidden">{c('addAccountGroup')}</span>
          </Button>
          <Button
            className="min-h-11 max-sm:px-2 max-[380px]:px-1.5"
            aria-label={c('addAccount')}
            onClick={() => setModal({ kind: 'account', data })}
          >
            <PlusIcon aria-hidden="true" />
            <span className="sm:hidden">{c('directory.shortAccount')}</span>
            <span className="max-sm:hidden">{c('addAccount')}</span>
          </Button>
        </div>
      </div>
      {query.isError && <ApiErrorAlert error={query.error} />}
      {mutation.variables?.quick && <ChangeError error={mutation.error} />}
      {!data.accounts.length ? (
        <Card className="p-5 text-sm text-muted-foreground">{c('directory.empty')}</Card>
      ) : (
        <div className={cn('empty:hidden', item && 'max-lg:hidden')}>
          <BalanceEstimate key={data.snapshots.at(-1)?.capturedAt} owner={owner} data={data} />
          {!common && facts.size > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">{c('directory.latest')}</p>
          )}
        </div>
      )}
      <div className={cn('grid items-start gap-5', item && 'lg:grid-cols-2')}>
        <div className={cn('grid min-w-0 gap-4', item && 'max-lg:hidden')}>
          {visible.map((group) => {
            const total = groupFact(group.items, facts)
            const id = group.id ?? 'none'
            return (
              <Card key={id} className="relative min-w-0 gap-0 overflow-hidden rounded-xl py-0">
                <Collapsible.Root {...fold(id)}>
                  <div className="relative flex items-center bg-muted px-3 sm:px-5">
                    <Collapsible.Trigger
                      aria-label={group.name}
                      render={
                        <Button
                          variant="ghost"
                          className="peer absolute inset-0 aria-expanded:bg-transparent h-full w-full rounded-none hover:bg-foreground/5 focus-visible:ring-inset"
                        />
                      }
                    />
                    <ChevronDownIcon
                      aria-hidden="true"
                      className="pointer-events-none relative me-2 size-4 shrink-0 text-muted-foreground motion-safe:transition-transform peer-aria-expanded:rotate-180"
                    />
                    <span className="pointer-events-none relative min-h-12 min-w-0 content-center py-2 pe-2 text-sm font-semibold wrap-anywhere">
                      {group.name}
                    </span>
                    {group.id && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="relative size-11 text-muted-foreground hover:bg-foreground/5"
                        aria-label={c('directory.changeGroup') + ' / ' + group.name}
                        onClick={() =>
                          setModal({ kind: 'group', data, group: { id, name: group.name } })
                        }
                      >
                        <PencilIcon aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="relative size-11 hover:bg-foreground/5"
                      aria-label={c('directory.addTo', { name: group.name })}
                      title={c('directory.addTo', { name: group.name })}
                      onClick={() => setModal({ kind: 'account', data, initialGroup: group.id })}
                    >
                      <PlusIcon aria-hidden="true" />
                    </Button>
                    {total !== undefined && (
                      <span className="pointer-events-none relative ms-auto max-w-[45%] shrink-0 ps-1 text-end text-sm font-semibold wrap-anywhere tabular-nums">
                        {exactMoney(total, locale)}
                      </span>
                    )}
                  </div>
                  <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden motion-safe:transition-[height] motion-safe:duration-200 data-starting-style:h-0 data-ending-style:h-0">
                    <div className="divide-y border-t">
                      {group.items.length ? (
                        group.items.map(row)
                      ) : (
                        <p className="p-4 text-sm text-muted-foreground">
                          {c('directory.emptyGroup')}
                        </p>
                      )}
                    </div>
                  </Collapsible.Panel>
                </Collapsible.Root>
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
        <AccountEditor
          {...props}
          data={modal.data}
          original={modal.item}
          initialGroup={modal.initialGroup}
        />
      )}
      {modal?.kind === 'group' && <GroupEditor {...props} data={modal.data} group={modal.group} />}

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
