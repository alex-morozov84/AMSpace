import type { AccountDirectory } from '@amcore/shared'

export function ungroupedName(directory: AccountDirectory, label: string) {
  const taken = new Set(directory.groups.map((group) => group.name.normalize('NFKC').toLowerCase()))
  let name = label
  let suffix = 1
  while (taken.has(name.normalize('NFKC').toLowerCase())) name = label + ' (' + suffix++ + ')'
  return name
}

export function accountLabels(directory: AccountDirectory, ungrouped: string) {
  const groups = new Map(directory.groups.map((group) => [group.id, group.name]))
  const seen = new Set<string>()
  const duplicate = new Set<string>()
  const key = (name: string) => name.normalize('NFKC').toLowerCase()
  for (const { name } of directory.accounts) {
    if (seen.has(key(name))) duplicate.add(key(name))
    seen.add(key(name))
  }
  return directory.accounts.map((account) => ({
    ...account,
    name: duplicate.has(key(account.name))
      ? [
          account.groupId ? groups.get(account.groupId) : ungroupedName(directory, ungrouped),
          account.name,
        ].join(' / ')
      : account.name,
  }))
}
