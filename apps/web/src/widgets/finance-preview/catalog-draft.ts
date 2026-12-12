import type { CategoryLinks } from './catalog-links-editor'
import type { Draft } from './catalog-mutation'

export function hasCatalogChanges(draft: Draft) {
  const { original, name, group, links } = draft
  if (Boolean(draft.favorite) !== Boolean(original?.favorite)) return true
  if (!original)
    return Boolean(name.trim() || group !== draft.initialGroup || Object.keys(links ?? {}).length)
  if (name.trim() !== original.name || (group ?? '') !== (original.group ?? '')) return true
  if (!original.links) return Boolean(Object.keys(links ?? {}).length)
  const ids = new Set([...Object.keys(links ?? {}), ...Object.keys(original.links ?? {})])
  return [...ids].some((id) => links?.[id]?.favorite !== original.links?.[id]?.favorite)
}

export function changeLink(
  links: CategoryLinks,
  id: string,
  original: CategoryLinks[string],
  next: CategoryLinks[string]
) {
  const changes = { ...links }
  if (original?.favorite === next?.favorite) delete changes[id]
  else changes[id] = next
  return changes
}
