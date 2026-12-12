import { useTranslations } from 'next-intl'
import { type FinanceCatalogRenameImpact, financeCatalogRenameImpactSchema } from '@amcore/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { toast } from '@/shared/ui/toast'

import type { CategoryLinks } from './catalog-links-editor'
import { financeKey, sessionHeaders } from './journal-api'

export type Entry = {
  id: string
  name: string
  group?: string
  links?: CategoryLinks
  archived?: boolean
  favorite?: boolean
}
export type Kind = 'group' | 'category' | 'seller'
export type CatalogTab = 'categories' | 'income' | 'sellers' | 'sources'
export type RenameListener = (
  kind: 'income' | 'expense' | 'merchant',
  from: string,
  to: string
) => void
export type Draft = Entry & {
  income?: boolean
  kind: Kind
  original?: Entry
  initialGroup?: string
}

export function useCatalogMutation(
  owner: QueryOwner | undefined,
  onImpact: (impact: FinanceCatalogRenameImpact | undefined) => void,
  onSaved: () => void,
  onLinksSaved: () => void,
  onRename?: RenameListener
) {
  const t = useTranslations('financePreview.catalogPrototype')
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({
      draft,
      removing,
      linksOnly,
      expected,
    }: {
      draft: Draft
      removing?: boolean
      linksOnly?: boolean
      expected?: FinanceCatalogRenameImpact
    }) => {
      if (!owner) throw new Error('Missing finance session')
      const headers = sessionHeaders(owner)
      const options = { headers }
      const root = '/finance/catalog'
      const categoryKind = draft.income ? 'income' : 'expense'
      if (draft.kind === 'group') {
        if (removing)
          await apiClient.delete(root + '/groups?id=' + draft.id + '&kind=' + categoryKind, options)
        else
          await apiClient.put(
            root + '/groups',
            { id: draft.id, name: draft.name, kind: categoryKind },
            options
          )
        return true
      }
      const kind = draft.kind === 'category' ? categoryKind : 'merchant'
      const groupId = kind !== 'merchant' ? draft.group || null : undefined
      if (removing) {
        await apiClient.patch(
          root + '/entries',
          { id: draft.id, archived: !draft.archived },
          options
        )
        return true
      }
      const changes = Object.entries(draft.links ?? {}).map(([id, link]) => ({
        id,
        linked: Boolean(link),
        favorite: link?.favorite ?? false,
      }))
      if (!draft.original) {
        await apiClient.post(
          root + '/entries',
          { kind, name: draft.name, groupId, changes, favorite: draft.favorite },
          options
        )
        return true
      }
      if (linksOnly) {
        await apiClient.patch(root + '/entries', { id: draft.id, changes }, options)
        return true
      }
      const rename =
        draft.name.trim() !== draft.original.name
          ? { group: kind, from: draft.original.name, to: draft.name }
          : undefined
      let impact = expected
      if (rename && !impact) {
        const session = captureQuerySession(client)
        impact = financeCatalogRenameImpactSchema.parse(
          await apiClient.post(root + '/rename/preview', rename, options)
        )
        if (impact.merge || impact.operations > 0 || !isCurrentQuerySession(client, session))
          return impact
      }
      await apiClient.patch(
        root + '/entries',
        {
          id: draft.id,
          groupId: groupId === (draft.original.group || null) ? undefined : groupId,
          changes,
          favorite: draft.favorite !== draft.original.favorite ? draft.favorite : undefined,
          rename: rename && impact ? { ...rename, expected: impact } : undefined,
        },
        options
      )
      return true
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: (result, { draft, removing, linksOnly, expected }, captured) => {
      if (!owner || !isCurrentQuerySession(client, captured)) return
      if (result !== true) {
        onImpact(result)
        return
      }
      if (linksOnly) {
        void client.invalidateQueries({ queryKey: financeKey(owner), refetchType: 'none' })
        void client.resetQueries({
          queryKey: [
            ...financeKey(owner),
            'catalog-management',
            'entries',
            { relatedTo: draft.id },
          ],
        })
        onLinksSaved()
        toast.add({
          type: 'success',
          title: t(draft.kind === 'category' ? 'placesSaved' : 'categoriesSaved'),
        })
        return
      }
      void client.invalidateQueries({ queryKey: financeKey(owner) })
      if (
        !removing &&
        draft.original &&
        draft.kind !== 'group' &&
        draft.name.trim() !== draft.original.name
      ) {
        onRename?.(
          draft.kind === 'seller' ? 'merchant' : draft.income ? 'income' : 'expense',
          draft.original.name,
          expected?.destination ?? draft.name.trim()
        )
      }
      onSaved()
      toast.add({
        type: 'success',
        title: t(
          removing
            ? draft.kind === 'group'
              ? 'entryDeleted'
              : draft.archived
                ? 'entryRestored'
                : 'entryArchived'
            : 'entrySaved',
          { name: draft.name }
        ),
      })
    },
  })
}
