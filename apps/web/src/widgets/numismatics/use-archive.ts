import { useRef, useState } from 'react'
import {
  archiveSchema,
  type CoinArchiveView,
  type CoinCommand,
  coinDetailSchema,
  coinUploadedSchema,
} from '@amcore/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import { getErrorStatus } from '@/shared/api/errors'
import { retryRateLimitedRead } from '@/shared/api/query-client'
import {
  captureQuerySession,
  isCurrentQuerySession,
  personalKey,
  type QueryOwner,
  sameQueryOwner,
} from '@/shared/api/query-session'

import { readIfActive } from './read-if-active'
import { refreshCoin } from './use-gallery'

import 'client-only'

const path = '/numismatics'
export const filterKey = (owner: QueryOwner) => [...personalKey(owner), 'coin-filters']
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
      archiveSchema.parse(
        await readIfActive(signal, () => apiClient.get(path, { signal, headers }))
      ),
    retry: retryRateLimitedRead,
  })
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  async function change(input: CoinCommand) {
    const draft =
      input.action === 'finish' ? query.data?.drafts.find((d) => d.id === input.id) : undefined
    const id =
      input.action === 'finish'
        ? draft?.kind === 'place'
          ? null
          : (draft?.coinId ?? input.id)
        : 'version' in input
          ? input.id
          : null
    async function update() {
      if (!current()) return
      if (input.action === 'finish' || input.action === 'edit' || input.action === 'correct')
        void client.invalidateQueries({ queryKey: filterKey(owner) })
      if (!id) return
      await client.invalidateQueries({ queryKey: [...personalKey(owner), 'coin', id] })
      if (current())
        await refreshCoin(client, owner, id, current).catch(() =>
          client.resetQueries({ queryKey: [...personalKey(owner), 'coin-gallery'] })
        )
    }
    if (!current() || active.current) return
    active.current = true
    setError(undefined)
    setBusy(true)
    try {
      const result = archiveSchema.parse(await apiClient.put(path, input, { headers }))
      await client.cancelQueries({ queryKey })
      if (!current()) return
      client.setQueryData(queryKey, result)
      await update()
      return current() ? result : undefined
    } catch (e) {
      if (!current()) return
      const refreshed = await query.refetch()
      if (!current()) return
      const state = refreshed.data
      if (
        input.action === 'pause' &&
        !refreshed.error &&
        state?.drafts.some(
          (d) => d.id === input.id && d.selection?.revision === input.selection.revision
        )
      )
        return state
      if (
        input.action === 'discard' &&
        state &&
        !refreshed.error &&
        !state.drafts.some((d) => d.id === input.id) &&
        getErrorStatus(e) !== 409
      )
        return state
      if (
        input.action === 'finish' &&
        state &&
        !refreshed.error &&
        !state.drafts.some((d) => d.id === input.id) &&
        getErrorStatus(e) !== 409
      ) {
        const item = id
          ? await readCoin(owner, id).catch(() => undefined)
          : state.places.find((p) => p.id === draft?.placeId)
        if (
          current() &&
          item &&
          input.files.every((file) =>
            item.photos.some((p) => p.id === file.id && p.role === file.role)
          )
        ) {
          await update()
          return current() ? state : undefined
        }
      }
      if (current()) setError(e)
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  async function upload(draft: CoinArchiveView['drafts'][number], id: string, file: File) {
    if (!current()) return false
    const batch = draft.id
    const params = new URLSearchParams({ kind: draft.kind })
    if (draft.placeId) params.set('placeId', draft.placeId)
    if (draft.coinId) params.set('coinId', draft.coinId)
    const payload = new FormData()
    payload.append('file', file)
    try {
      coinUploadedSchema.parse(
        await apiClient.putForm(path + '/uploads/' + batch + '/' + id + '?' + params, payload, {
          headers,
        })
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

export async function readCoin(owner: QueryOwner, id: string, signal?: AbortSignal) {
  return coinDetailSchema.parse(
    await apiClient.get(path + '/coins/' + id, { headers: headersFor(owner), signal })
  )
}
export function useCoin(owner: QueryOwner, id?: string) {
  return useQuery({
    queryKey: [...personalKey(owner), 'coin', id],
    enabled: !!id,
    queryFn: ({ signal }) => readIfActive(signal, () => readCoin(owner, id!, signal)),
    retry: retryRateLimitedRead,
    gcTime: 0,
  })
}
