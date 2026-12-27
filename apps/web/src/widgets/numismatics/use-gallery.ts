import { useEffect, useRef } from 'react'
import { type CoinGalleryQuery, type CoinPage, coinPageSchema } from '@amcore/shared'
import { type InfiniteData, type QueryClient, useInfiniteQuery } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import { retryRateLimitedRead } from '@/shared/api/query-client'
import { personalKey, type QueryOwner } from '@/shared/api/query-session'

import { readIfActive } from './read-if-active'

import 'client-only'

const prefix = (owner: QueryOwner) => [...personalKey(owner), 'coin-gallery']
const request = async (owner: QueryOwner, input: CoinGalleryQuery, signal?: AbortSignal) =>
  coinPageSchema.parse(
    await apiClient.post('/numismatics/gallery', input, {
      signal,
      headers: { 'x-amcore-context-session': owner.contextSession },
    })
  )

export function useGallery(owner: QueryOwner, input: CoinGalleryQuery) {
  const query = useInfiniteQuery({
    queryKey: [...prefix(owner), input],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) =>
      readIfActive(signal, () => request(owner, { ...input, cursor: pageParam }, signal)),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: retryRateLimitedRead,
    staleTime: Infinity,
    gcTime: 0,
  })
  const marker = useRef<HTMLDivElement>(null)
  const { hasNextPage, fetchNextPage, isFetching, isError } = query
  useEffect(() => {
    const node = marker.current
    if (!node || !hasNextPage || isFetching || isError) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect()
          void fetchNextPage({ cancelRefetch: false })
        }
      },
      { rootMargin: '320px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasNextPage, fetchNextPage, isFetching, isError])
  return {
    query,
    marker,
    list: query.data?.pages.flatMap((p) => p.data) ?? [],
    total: query.data?.pages[0]?.total ?? 0,
  }
}

// Recheck only the changed card against each mounted filter. Keep all earlier cursor boundaries.
export async function refreshCoin(
  client: QueryClient,
  owner: QueryOwner,
  id: string,
  current: () => boolean
) {
  const all = client.getQueriesData<InfiniteData<CoinPage>>({
    queryKey: prefix(owner),
    type: 'active',
  })
  for (const [queryKey, old] of all) {
    if (!old || !current()) continue
    const input = queryKey.at(-1) as CoinGalleryQuery
    const row = (await request(owner, { ...input, id })).data[0]
    if (!current()) return
    const loaded = old.pages.some((p) => p.data.some((c) => c.id === id))
    if (!loaded) {
      if (row)
        client.setQueryData<InfiniteData<CoinPage>>(queryKey, (previous) => {
          if (!previous || previous.pages.some((p) => p.data.some((c) => c.id === id)))
            return previous
          const before = (item: typeof row) => {
            const comparison =
              item.createdAt.localeCompare(row.createdAt) || item.id.localeCompare(row.id)
            return input.order === 'recent' ? comparison < 0 : comparison > 0
          }
          const index = previous.pages.findIndex((p) => p.data.some(before))
          const pages = previous.pages.map((p, i) => {
            const total = p.total === undefined ? undefined : p.total + 1
            if (index !== i && !(index < 0 && i === previous.pages.length - 1 && !p.hasMore))
              return { ...p, total }
            const data = p.data.slice()
            data.splice(index < 0 ? data.length : data.findIndex(before), 0, row)
            return { ...p, total, data }
          })
          return { ...previous, pages }
        })
      continue
    }
    client.setQueryData<InfiniteData<CoinPage>>(
      queryKey,
      (previous) =>
        previous && {
          ...previous,
          pages: previous.pages.map((p) => ({
            ...p,
            total: p.total === undefined ? undefined : p.total - (row ? 0 : 1),
            data: p.data.flatMap((c) => (c.id !== id ? [c] : row ? [row] : [])),
          })),
        }
    )
  }
}
