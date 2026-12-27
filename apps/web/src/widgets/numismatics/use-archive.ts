import { useRef, useState } from 'react'
import { archiveSchema, type CoinCommand, coinUploadedSchema } from '@amcore/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import { getErrorStatus } from '@/shared/api/errors'
import {
  captureQuerySession,
  isCurrentQuerySession,
  personalKey,
  type QueryOwner,
  sameQueryOwner,
} from '@/shared/api/query-session'

import 'client-only'

const path = '/numismatics'
export const headersFor = (owner: QueryOwner) => ({
  'x-amcore-context-session': owner.contextSession,
})
export type ArchiveActions = ReturnType<typeof useArchive>
export function useArchive(owner: QueryOwner) {
  const client = useQueryClient()
  const headers = headersFor(owner)
  const queryKey = [...personalKey(owner), 'coins']
  const session = captureQuerySession(client)
  const current = () =>
    sameQueryOwner(session.owner, owner) && isCurrentQuerySession(client, session)
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) =>
      archiveSchema.parse(await apiClient.get(path, { signal, headers })),
    retry: false,
    refetchInterval: (q) =>
      q.state.data?.coins.some((c) => c.photos.some((f) => !f.preview)) ||
      q.state.data?.places.some((p) => p.photos.some((f) => !f.preview))
        ? 15000
        : false,
  })
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  async function change(input: CoinCommand) {
    if (!current() || active.current) return
    active.current = true
    setError(undefined)
    setBusy(true)
    try {
      const result = archiveSchema.parse(await apiClient.put(path, input, { headers }))
      await client.cancelQueries({ queryKey })
      if (!current()) return
      client.setQueryData(queryKey, result)
      return result
    } catch (e) {
      if (!current()) return
      const refreshed = await query.refetch()
      if (!current()) return
      const state = refreshed.data
      if (
        input.action === 'finish' &&
        state &&
        !refreshed.error &&
        !state.drafts.some((d) => d.id === input.id) &&
        [...state.places, ...state.coins].some((item) =>
          input.files.every((file) =>
            item.photos.some((p) => p.id === file.id && p.role === file.role)
          )
        ) &&
        getErrorStatus(e) !== 409
      )
        return refreshed.data
      setError(e)
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  async function upload(batch: string, id: string, file: File) {
    if (!current()) return false
    const payload = new FormData()
    payload.append('file', file)
    try {
      coinUploadedSchema.parse(
        await apiClient.putForm(path + '/uploads/' + batch + '/' + id, payload, { headers })
      )
    } catch (e) {
      if (getErrorStatus(e) === 400 || getErrorStatus(e) === 413) return false
    }
    if (!current()) return false
    const state = await query.refetch()
    return (
      !state.error &&
      !!state.data?.drafts
        .find((d) => d.id === batch)
        ?.photos.some((p) => p.id === id && p.state === 'ready')
    )
  }
  return { owner, query, change, upload, current, busy, error, clear: () => setError(undefined) }
}
