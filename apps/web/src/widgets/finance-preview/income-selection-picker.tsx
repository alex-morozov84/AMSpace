import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { FINANCE_INCOME_REPORT_MAX_SELECTION_LENGTH } from '@amcore/shared'

import type { QueryOwner } from '@/shared/api/query-session'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { toast } from '@/shared/ui/toast'

import { useCatalogEntries, useCatalogGroups } from './catalog-resource'
import { MultiPicker } from './controls'
import { type IncomeSelection, incomeSelectionParams } from './income-selection'

type Node = { id: string; label: string; checked: boolean | 'mixed'; children?: Node[] }
type Selection = { all: boolean; exceptions: string[] }
const emptySelection: Selection = { all: false, exceptions: [] }
const ungrouped = 'ungrouped'

function selected(selection: Selection, project: string) {
  return selection.all !== selection.exceptions.includes(project)
}

function groupChecked(
  selection: Selection,
  children: Node[],
  allPagesLoaded: boolean
): Node['checked'] {
  if (!selection.exceptions.length) return selection.all
  if (allPagesLoaded && children.length) {
    if (children.every(({ checked }) => checked === false)) return false
  }
  return 'mixed'
}

export function IncomeSelectionPicker({
  owner,
  picked,
  update,
}: {
  owner: QueryOwner
  picked: IncomeSelection
  update: (next: IncomeSelection) => void
}) {
  const t = useTranslations('financePreview.incomeReport')
  const format = useFormatter()
  const [rememberedLabels, setRememberedLabels] = useState<Map<string, string>>(() => new Map())
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const term = search.trim()
  const query = useDebouncedValue(term, 220)
  const groups = useCatalogGroups(owner, 'income')
  const matchingGroups = new Set(
    (groups.data ?? [])
      .filter(({ name }) => query && name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
      .map(({ id }) => id)
  )
  const singleGroup = matchingGroups.size === 1 ? [...matchingGroups][0] : undefined
  const entries = useCatalogEntries(owner, { kind: 'income', archived: 'all' }, open)
  const matches = useCatalogEntries(
    owner,
    { kind: 'income', archived: 'all', query },
    open && Boolean(query)
  )
  const branch = useCatalogEntries(
    owner,
    { kind: 'income', archived: 'all', groupId: singleGroup },
    open && Boolean(singleGroup)
  )
  const fullProjects = entries.data?.pages.flatMap(({ items }) => items) ?? []
  const foundProjects = query ? (matches.data?.pages.flatMap(({ items }) => items) ?? []) : []
  const branchProjects = singleGroup ? (branch.data?.pages.flatMap(({ items }) => items) ?? []) : []
  const projects = [
    ...new Map(
      [...fullProjects, ...foundProjects, ...branchProjects].map((project) => [project.id, project])
    ).values(),
  ]
  const visibleProjectIds = new Set(foundProjects.map(({ id }) => 'project:' + id))
  const fullDirectoryLoaded = Boolean(entries.data && !entries.hasNextPage)
  const fullBranchLoaded = Boolean(singleGroup && branch.data && !branch.hasNextPage)
  const byGroup = new Map<string, Node[]>()
  const groupByProject = new Map<string, string>()
  const projectLabels = new Map(rememberedLabels)
  for (const project of projects) {
    const group = project.groupId ?? ungrouped
    const children = byGroup.get(group) ?? []
    const key = 'project:' + project.id
    const label = project.archived ? t('archivedProject', { name: project.name }) : project.name
    groupByProject.set(key, group)
    projectLabels.set(key, label)
    children.push({
      id: key,
      label,
      checked:
        group === ungrouped
          ? Boolean(picked[key]?.all)
          : selected(picked[group] ?? emptySelection, key),
    })
    byGroup.set(group, children)
  }
  const nodes: Node[] = (groups.data ?? []).flatMap(({ id: group, name }) => {
    const children = byGroup.get(group) ?? []
    const visible =
      !query || matchingGroups.has(group)
        ? children
        : children.filter(({ id }) => visibleProjectIds.has(id))
    if (query && !matchingGroups.has(group) && !visible.length) return []
    return [
      {
        id: group,
        label: name,
        checked: groupChecked(
          picked[group] ?? emptySelection,
          children,
          fullDirectoryLoaded || (group === singleGroup && fullBranchLoaded)
        ),
        children: visible,
      },
    ]
  })
  nodes.push(
    ...(byGroup.get(ungrouped) ?? []).filter(({ id }) => !query || visibleProjectIds.has(id))
  )

  const groupLabels = new Map(groups.data?.map(({ id, name }) => [id, name]))
  const summary = Object.entries(picked).flatMap(([key, { all, exceptions }]) => {
    if (key.startsWith('project:')) {
      const label = projectLabels.get(key)
      return all && label ? [label] : []
    }
    const projects = exceptions.flatMap((id) => projectLabels.get(id) ?? [])
    if (!all) return projects
    const group = groupLabels.get(key)
    if (!group) return []
    if (!exceptions.length) return [group]
    return [
      projects.length === exceptions.length
        ? t('groupExceptProjects', {
            group,
            count: projects.length,
            projects: format.list(projects.map((name) => t('excludedProjectName', { name }))),
          })
        : t('groupExceptCount', { group, count: exceptions.length }),
    ]
  })

  function apply(next: IncomeSelection) {
    if (
      Object.values(incomeSelectionParams(next)).some(
        (value) => value && value.length > FINANCE_INCOME_REPORT_MAX_SELECTION_LENGTH
      )
    ) {
      toast.add({ type: 'error', title: t('selectionLimit') })
      return
    }
    const selectedIds = Object.entries(next).flatMap(([key, selection]) =>
      key.startsWith('project:') && selection.all ? [key] : selection.exceptions
    )
    setRememberedLabels(
      new Map(
        selectedIds.flatMap((id) => {
          const label = projectLabels.get(id)
          return label ? [[id, label]] : []
        })
      )
    )
    update(next)
  }

  function change(key: string, checked: boolean) {
    const group = groupByProject.get(key)
    if (!group || group === ungrouped) {
      apply({ ...picked, [key]: { all: checked, exceptions: [] } })
      return
    }
    const current = picked[group] ?? emptySelection
    const exceptions = current.exceptions.filter((id) => id !== key)
    if (current.all !== checked) exceptions.push(key)
    const allKnown = fullDirectoryLoaded || (group === singleGroup && fullBranchLoaded)
    const noneRemain =
      current.all && allKnown && byGroup.get(group)?.every(({ id }) => exceptions.includes(id))
    apply({ ...picked, [group]: noneRemain ? emptySelection : { ...current, exceptions } })
  }

  function changeOpen(visible: boolean) {
    setOpen(visible)
    if (!visible) setSearch('')
  }

  const count = Object.values(picked).reduce(
    (total, selection) => total + (selection.all ? 1 : selection.exceptions.length),
    0
  )
  const resources = !query
    ? [entries]
    : singleGroup
      ? [matches, branch]
      : matchingGroups.size
        ? [matches, entries]
        : [matches]
  const busy =
    groups.isPending || term !== query || resources.some((resource) => resource.isPending)
  const error = groups.error ?? resources.find((resource) => resource.isError)?.error
  const more = resources.find((resource) => resource.hasNextPage)
  const items = nodes.flatMap((node) => [
    {
      value: node.id,
      label: node.label,
      branch: Boolean(node.children),
      mixed: node.checked === 'mixed',
    },
    ...(node.children ?? []).map((child) => ({
      value: child.id,
      label: child.label,
      parent: node.id,
    })),
  ])
  const values = nodes.flatMap((node) => [
    ...(node.checked === true ? [node.id] : []),
    ...(node.children ?? []).filter(({ checked }) => checked === true).map(({ id }) => id),
  ])

  function changeValues(next: string[]) {
    const added = next.find((value) => !values.includes(value))
    const removed = values.find((value) => !next.includes(value))
    if (added) change(added, true)
    else if (removed) change(removed, false)
  }

  return (
    <MultiPicker
      title={t('groupsAndProjects')}
      items={items}
      values={values}
      change={changeValues}
      reset={() => apply({})}
      summary={format.list(summary, { type: 'unit' })}
      tree={{ count, searching: Boolean(term) }}
      remote={{
        options: busy ? [] : items.map(({ value }) => value),
        open: changeOpen,
        search: setSearch,
        more: more && !busy ? () => void more.fetchNextPage() : undefined,
        busy,
        loadingLabel: t('loadingChoices'),
        error,
      }}
    />
  )
}
