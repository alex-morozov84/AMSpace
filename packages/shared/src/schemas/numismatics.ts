import { z } from 'zod'

export const COIN_MAX_BYTES = 6 * 1024 * 1024
export const COIN_MIMES = ['image/jpeg', 'image/webp', 'image/png'] as const
const id = z.uuid()
const short = z.string().trim().max(120)
const location = { placeId: id.nullable(), position: short }
const details = {
  title: short,
  note: z.string().max(5000),
  contributor: short,
  source: short,
  condition: short,
}
const version = { id, version: z.number().int().positive() }
const batch = {
  id,
  kind: z.enum(['new', 'place', 'append']),
  placeId: id.nullable(),
  coinId: id.nullable(),
}
const role = z.enum(['front', 'back', 'edge', 'detail'])
export const coinCommandSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create') }),
  z.strictObject({
    action: z.literal('place'),
    id,
    name: short.min(1),
    kind: short.min(1),
    parentId: id.nullable(),
  }),
  z.strictObject({ action: z.literal('start'), ...batch }),
  z.strictObject({
    action: z.literal('finish'),
    id,
    command: id,
    files: z.array(z.strictObject({ id, role })).min(1).max(12),
    original: z.boolean().nullable(),
    position: short,
  }),
  z.strictObject({ action: z.literal('edit'), ...version, ...details }),
  z.strictObject({ action: z.literal('move'), ...version, ...location }),
  z.strictObject({
    action: z.literal('correct'),
    ...version,
    ...location,
    original: z.boolean().nullable(),
    reason: short.min(1),
  }),
])
export const coinFileSchema = z.object({ id, batchId: id })
export const coinDownloadSchema = z.object({ id, variant: z.enum(['original', 'small', 'medium']) })
export const coinUploadedSchema = z.object({ id })
const photo = z.object({
  id,
  state: z.string(),
  role: role.nullable(),
  preview: z.boolean(),
  createdAt: z.string(),
})
const placement = z.object({
  ...location,
  original: z.boolean(),
  path: z.array(z.string()),
  since: z.string(),
  until: z.string().nullable(),
})
export const archiveSchema = z.object({
  exists: z.boolean(),
  places: z.array(
    z.object({ id, name: short, kind: short, parentId: id.nullable(), photos: z.array(photo) })
  ),
  drafts: z.array(z.object({ ...batch, photos: z.array(photo) })),
  coins: z.array(
    z.object({
      ...version,
      ...details,
      number: z.number(),
      createdAt: z.string(),
      original: z.boolean().nullable(),
      photos: z.array(photo),
      placements: z.array(placement),
      corrections: z.array(z.object({ reason: short, at: z.string() })),
    })
  ),
})
export type CoinCommand = z.infer<typeof coinCommandSchema>
export type CoinArchiveView = z.infer<typeof archiveSchema>
export type CoinView = CoinArchiveView['coins'][number]
export type CoinImage = CoinView['photos'][number]
