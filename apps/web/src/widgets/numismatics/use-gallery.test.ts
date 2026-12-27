import type { CoinPage } from '@amcore/shared'
import { expect, it } from 'vitest'

import { updatePages } from './use-gallery'

function coin(number: number): CoinPage['data'][number] {
  return {
    id: String(number).padStart(3, '0'),
    number,
    createdAt: '2026-12-27T00:00:00Z',
    title: '',
    denomination: '',
    year: '',
    country: '',
    original: null,
    location: null,
    cover: null,
    front: null,
    back: null,
  }
}
const first = {
  data: Array.from({ length: 30 }, (_, i) => coin(i + 1)),
  total: 60,
  hasMore: true,
  nextCursor: 'next',
}
const end = { hasMore: false, nextCursor: null }
it('preserves the count and cursor after two edits beyond the first page', () => {
  const match = { ...end, total: 60, data: [coin(37)] }
  const once = updatePages([first], 'oldest', coin(37).id, match)
  const twice = updatePages(once, 'oldest', coin(37).id, match)
  expect(twice).toEqual([first])
  const removed = updatePages(twice, 'oldest', coin(37).id, { ...end, total: 59, data: [] })
  expect(removed).toEqual([{ ...first, total: 59 }])
})
it('inserts a match once in tied date order and removes it when filtered out', () => {
  const item = coin(31)
  const pages = [{ ...first, data: first.data.toReversed() }]
  const match = { ...end, total: 61, data: [item] }
  const added = updatePages(pages, 'recent', item.id, match)
  expect(added[0].data).toEqual([item, ...pages[0].data])
  expect(updatePages(added, 'recent', item.id, match)).toEqual(added)
  expect(updatePages(added, 'recent', item.id, { ...end, total: 60, data: [] })).toEqual(pages)
})
