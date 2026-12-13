import { type ReactNode, useState } from 'react'
import { useLocale } from 'next-intl'
import { Collapsible } from '@base-ui/react/collapsible'
import { ChevronDownIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'

import { exactMoney } from './exact-money'
import type { Account, AccountGroup, Point } from './model'

export function pointAccounts(accounts: Account[], point?: Point, groups: AccountGroup[] = []) {
  const captured = point?.accountGroups
  const rows = accounts.map((account) =>
    captured && Object.hasOwn(captured, account.id)
      ? { ...account, groupId: captured[account.id] }
      : account
  )
  if (!captured) return rows
  return rows.map((row, index) => {
    const current = accounts[index]!
    if (
      current.groupId === row.groupId ||
      !rows.some(
        (other) =>
          other.id !== row.id &&
          other.groupId === row.groupId &&
          other.name.normalize('NFKC').toLowerCase() === row.name.normalize('NFKC').toLowerCase()
      )
    )
      return row
    const group = groups.find((g) => g.id === (current.groupId ?? ''))
    return group ? { ...row, name: row.name + ' (' + group.name + ')' } : row
  })
}

export function AccountGroups({
  accounts,
  groups,
  balances,
  expand = false,
  forceOpen = false,
  renderAccount,
}: {
  accounts: Account[]
  groups: AccountGroup[]
  balances?: Record<string, number>
  expand?: boolean
  forceOpen?: boolean
  renderAccount: (account: Account) => ReactNode
}) {
  const knownGroups = new Set(groups.map(({ id }) => id))
  return (
    <div className="grid gap-3">
      {groups.map((group) => {
        const members = accounts.filter(({ groupId }) => (groupId ?? '') === group.id)
        return (
          members.length > 0 && (
            <AccountGroupSection
              key={group.id}
              name={group.name}
              amounts={members.map(({ id }) => balances?.[id])}
              expand={expand}
              forceOpen={forceOpen}
            >
              {members.map(renderAccount)}
            </AccountGroupSection>
          )
        )
      })}
      {accounts.filter(({ groupId }) => !knownGroups.has(groupId ?? '')).map(renderAccount)}
    </div>
  )
}

export function AccountGroupSection({
  name,
  amounts = [],
  expand = false,
  forceOpen = false,
  children,
}: {
  name: string
  amounts?: (number | undefined)[]
  expand?: boolean
  forceOpen?: boolean
  children: ReactNode
}) {
  const locale = useLocale()
  const [open, setOpen] = useState(expand)
  const entered = amounts.filter((value): value is number => Number.isSafeInteger(value))
  return (
    <Collapsible.Root
      open={forceOpen || open}
      onOpenChange={setOpen}
      className="min-w-0 overflow-hidden rounded-xl border bg-card"
    >
      <Collapsible.Trigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="group h-auto min-h-12 w-full justify-start gap-2 rounded-none bg-muted px-3 text-start font-semibold whitespace-normal hover:bg-foreground/5 focus-visible:ring-inset"
          />
        }
      >
        <ChevronDownIcon
          aria-hidden="true"
          className="text-muted-foreground motion-safe:transition-transform group-aria-expanded:rotate-180"
        />
        <span className="min-w-0 flex-1 break-words">{name}</span>
        {entered.length > 0 && (
          <span className="max-w-1/2 shrink-0 text-end wrap-anywhere tabular-nums">
            {exactMoney(
              entered.reduce((sum, value) => sum + BigInt(value), BigInt(0)),
              locale
            )}
          </span>
        )}
      </Collapsible.Trigger>
      <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden motion-safe:transition-[height] motion-safe:duration-200 data-starting-style:h-0 data-ending-style:h-0">
        <div className="grid divide-y border-t">{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}
