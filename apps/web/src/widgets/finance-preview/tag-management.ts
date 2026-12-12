import { useTranslations } from 'next-intl'
import type { FinanceTag } from '@amcore/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { toast } from '@/shared/ui/toast'

import { financeKey, sessionHeaders } from './journal-api'

type TagChange = { tag: FinanceTag; remove?: boolean }

export function useTagManagement(owner: QueryOwner, saved: (change: TagChange) => void) {
  const t = useTranslations('financePreview.tags')
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ tag, remove }: TagChange) => {
      const path = '/finance/tags/' + tag.id
      const options = { headers: sessionHeaders(owner) }
      if (remove) await apiClient.delete(path, options)
      else await apiClient.patch(path, { name: tag.name }, options)
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: (_response, change, session) => {
      if (!isCurrentQuerySession(client, session)) return
      saved(change)
      void client.invalidateQueries({ queryKey: financeKey(owner) })
      toast.add({ type: 'success', title: t(change.remove ? 'deleted' : 'renamed') })
    },
  })
}
