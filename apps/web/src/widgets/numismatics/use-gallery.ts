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
    const result = await request(owner, { ...input, id })
    if (!current()) return
    client.setQueryData<InfiniteData<CoinPage>>(
      queryKey,
      (previous) =>
        previous && { ...previous, pages: updatePages(previous.pages, input.order, id, result) }
    )
  }
}

type Position = Pick<CoinPage['data'][number], 'id' | 'createdAt'>
type CachedPage = CoinPage & { boundary?: Position }

export function updatePages(
  pages: CachedPage[],
  order: CoinGalleryQuery['order'],
  id: string,
  result: CoinPage
): CachedPage[] {
  const row = result.data[0]
  // An unloaded match can be an existing coin beyond the last cursor.
  // Only the server knows whether it already contributed to the filtered total.
  const next = pages.map((page, index) => {
    const data = page.data.flatMap((item) => (item.id !== id ? [item] : row ? [row] : []))
    const updated: CachedPage = { ...page, data }
    if (index === 0) updated.total = result.total
    // The next cursor excludes its anchor even when an edit hides that row.
    const last = page.data.at(-1)
    if (page.hasMore && !page.boundary && !row && last?.id === id)
      updated.boundary = { id, createdAt: last.createdAt }
    return updated
  })
  if (!row || next.some((page) => page.data.some((item) => item.id === id))) return next
  const follows = (item: Position) => {
    const comparison = item.createdAt.localeCompare(row.createdAt) || item.id.localeCompare(row.id)
    return order === 'recent' ? comparison < 0 : comparison > 0
  }
  for (const page of next) {
    const index = page.data.findIndex(follows)
    if (
      index < 0 &&
      page.hasMore &&
      page.boundary?.id !== id &&
      !(page.boundary && follows(page.boundary))
    )
      continue
    page.data.splice(index < 0 ? page.data.length : index, 0, row)
    break
  }
  return next
}
