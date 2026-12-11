import { useTranslations } from 'next-intl'
import { type FinanceCatalogRenameImpact, financeCatalogRenameImpactSchema } from '@amcore/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import { getErrorStatus } from '@/shared/api/errors'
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
}
export type Kind = 'group' | 'category' | 'seller'
export type Draft = Entry & { kind: Kind; original?: Entry }

export function useCatalogMutation(
  owner: QueryOwner | undefined,
  impact: FinanceCatalogRenameImpact | undefined,
  onImpact: (impact: FinanceCatalogRenameImpact | undefined) => void,
  onSaved: () => void
) {
  const t = useTranslations('financePreview.catalogPrototype')
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ draft, removing }: { draft: Draft; removing?: boolean }) => {
      if (!owner) throw new Error('Missing finance session')
      const headers = sessionHeaders(owner)
      const options = { headers }
      const root = '/finance/catalog'
      if (draft.kind === 'group') {
        if (removing) await apiClient.delete(root + '/groups?id=' + draft.id, options)
        else await apiClient.put(root + '/groups', { id: draft.id, name: draft.name }, options)
        return true
      }
      const kind = draft.kind === 'category' ? 'expense' : 'merchant'
      const groupId = kind === 'expense' ? draft.group || null : undefined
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
          { kind, name: draft.name, groupId, changes },
          options
        )
        return true
      }
      const rename =
        draft.name.trim() !== draft.original.name
          ? { group: kind, from: draft.original.name, to: draft.name }
          : undefined
      if (rename && !impact)
        return financeCatalogRenameImpactSchema.parse(
          await apiClient.post(root + '/rename/preview', rename, options)
        )
      await apiClient.patch(
        root + '/entries',
        {
          id: draft.id,
          groupId: groupId === (draft.original.group || null) ? undefined : groupId,
          changes,
          rename: rename && impact ? { ...rename, expected: impact } : undefined,
        },
        options
      )
      return true
    },
    onMutate: () => captureQuerySession(client),
    onError: (error, _input, captured) => {
      if (impact && getErrorStatus(error) === 409 && isCurrentQuerySession(client, captured))
        onImpact(undefined)
    },
    onSuccess: (result, { draft, removing }, captured) => {
      if (!owner || !isCurrentQuerySession(client, captured)) return
      if (result !== true) {
        onImpact(result)
        return
      }
      void client.invalidateQueries({ queryKey: financeKey(owner) })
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
