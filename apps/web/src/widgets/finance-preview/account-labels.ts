import type { AccountDirectory } from '@amcore/shared'

import type { Account, AccountGroup, Point } from './model'

const key = (name: string) => name.normalize('NFKC').toLowerCase()

function uniqueLabel(taken: Set<string>, label: string) {
  let name = label
  let suffix = 1
  while (taken.has(key(name))) name = label + ' (' + suffix++ + ')'
  taken.add(key(name))
  return name
}

export function ungroupedName(directory: AccountDirectory, label: string) {
  return uniqueLabel(new Set(directory.groups.map((group) => key(group.name))), label)
}

export function accountLabels(directory: AccountDirectory, ungrouped: string) {
  const groups = new Map(directory.groups.map((group) => [group.id, group.name]))
  const taken = new Set<string>()
  const duplicate = new Set<string>()
  for (const { name } of directory.accounts) {
    if (taken.has(key(name))) duplicate.add(key(name))
    taken.add(key(name))
  }
  const fallback = ungroupedName(directory, ungrouped)
  return directory.accounts.map((account) => {
    if (!duplicate.has(key(account.name))) return account
    const group = account.groupId ? groups.get(account.groupId) : fallback
    return { ...account, name: uniqueLabel(taken, [group, account.name].join(' / ')) }
  })
}

export function blocks(data: AccountDirectory, ungrouped: string) {
  const groups: { id: string | null; name: string }[] = [...data.groups]
  groups.splice(data.ungroupedAt, 0, { id: null, name: ungroupedName(data, ungrouped) })
  return groups.map((group) => ({
    ...group,
    items: data.accounts.filter((item) => !item.archived && item.groupId === group.id),
  }))
}

export function scopeItems(
  groups: AccountGroup[],
  accounts: Account[],
  points: Point[],
  all: string
) {
  const historical = new Set(points.flatMap((p) => Object.values(p.accountGroups ?? {})))
  const taken = new Set([key(all)])
  const items = [{ value: 'all', label: all }]
  for (const group of groups) {
    const members = accounts.filter((a) => (a.groupId ?? '') === group.id)
    if (!members.length && !historical.has(group.id || null)) continue
    items.push({ value: 'g-' + group.id, label: uniqueLabel(taken, group.name) })
    for (const account of members) {
      items.push({
        value: account.id,
        label: uniqueLabel(taken, group.name + ' / ' + account.name),
      })
    }
  }
  return items
}
