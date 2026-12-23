export type IncomeSelection = Record<string, { all: boolean; exceptions: string[] }>

export function incomeSelectionParams(selection: IncomeSelection = {}) {
  const groups: string[] = []
  const projects: string[] = []
  const exclusions: string[] = []
  for (const [key, { all, exceptions }] of Object.entries(selection)) {
    if (key.startsWith('project:')) {
      if (all) projects.push(key.slice('project:'.length))
      continue
    }
    if (all) groups.push(key)
    const target = all ? exclusions : projects
    target.push(...exceptions.map((id) => id.slice('project:'.length)))
  }

  return {
    groupIds: groups.sort().join(',') || undefined,
    categoryIds: projects.sort().join(',') || undefined,
    excludedCategoryIds: exclusions.sort().join(',') || undefined,
  }
}
