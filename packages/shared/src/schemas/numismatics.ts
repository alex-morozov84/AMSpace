import { z } from 'zod'

import { cursorResponseSchema } from './pagination'

export const COIN_MAX_BYTES = 6 * 1024 * 1024
export const COIN_MIMES = ['image/jpeg', 'image/webp', 'image/png'] as const
const id = z.uuid()
const short = z.string().trim().max(120)
const location = { placeId: id.nullable(), position: short }
const description = { country: short, year: short, denomination: short }
const details = {
  ...description,
  metal: short.optional(),
  weight: short.optional(),
  diameter: short.optional(),
  edgeType: short.optional(),
  mint: short.optional(),
  mintMark: short.optional(),
  series: short.optional(),
  description: z.string().trim().max(2500).optional(),
  title: short,
  note: z.string().max(5000),
  contributor: short,
  source: short,
  condition: short,
}
export const coinFieldsSchema = z.strictObject(details)
export type CoinFields = z.infer<typeof coinFieldsSchema>
const recorded = z.object({
  ...location,
  original: z.boolean().nullable(),
  path: z.array(z.string()),
})
const version = { id, version: z.number().int().positive() }
const batch = {
  id,
  kind: z.enum(['new', 'place', 'append']),
  placeId: id.nullable(),
  coinId: id.nullable(),
}
const role = z.enum(['front', 'back', 'edge', 'detail'])
const selection = z.strictObject({
  ...location,
  original: z.boolean().nullable(),
  details: coinFieldsSchema,
  choices: z.array(z.strictObject({ id, role: role.or(z.literal('skip')) })).max(120),
  revision: id,
})
const expected = z.array(z.strictObject({ id, state: z.enum(['pending', 'ready']) })).min(1)
export const coinCommandSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create') }),
  z.strictObject({
    action: z.literal('place'),
    id,
    name: short.min(1),
    kind: short.min(1),
    parentId: id.nullable(),
  }),
  z.strictObject({ action: z.literal('discard'), id, previous: id.nullable(), expected }),
  z.strictObject({ action: z.literal('pause'), id, selection, previous: id.nullable() }),
  z.strictObject({
    action: z.literal('finish'),
    expected: expected.optional(),
    previous: id.nullable().optional(),
    id,
    command: id,
    details: coinFieldsSchema.optional(),
    placeId: id.nullable().optional(),
    files: z.array(z.strictObject({ id, role })).min(1).max(12),
    original: z.boolean().nullable(),
    position: short,
  }),
  z
    .strictObject({ action: z.literal('edit'), ...version, ...details })
    .partial({ country: true, year: true, denomination: true }),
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
  drafts: z.array(
    z.object({
      ...batch,
      number: z.number().nullish(),
      selection: selection.nullish(),
      photos: z.array(photo),
    })
  ),
})
export const coinDetailSchema = z.object({
  ...version,
  ...details,
  number: z.number(),
  createdAt: z.string(),
  original: z.boolean().nullable(),
  photos: z.array(photo),
  placements: z.array(placement),
  corrections: z.array(
    z.object({ reason: short, at: z.string(), before: recorded, after: recorded })
  ),
})
export type CoinCommand = z.infer<typeof coinCommandSchema>
export type CoinArchiveView = z.infer<typeof archiveSchema>
export type CoinView = z.infer<typeof coinDetailSchema>
export type CoinImage = CoinView['photos'][number]
const selectionFilter = z.union([short, z.array(short).max(100)])
export const coinGallerySchema = z.strictObject({
  search: z.string().trim().max(120),
  place: z.union([z.literal('all'), id, z.null()]),
  view: z.enum(['current', 'initial', 'unknown', 'later']),
  country: selectionFilter.optional(),
  year: selectionFilter.optional(),
  denomination: selectionFilter.optional(),
  locations: z
    .array(z.strictObject({ placeId: id.nullable(), path: z.array(short).max(50).optional() }))
    .max(100)
    .optional(),
  origins: z
    .array(z.enum(['initial', 'later', 'unknown']))
    .max(3)
    .optional(),
  initialPath: z.array(short).optional(),
  order: z.enum(['recent', 'oldest']),
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .max(256)
    .optional(),
  id: id.optional(),
})
export const coinFiltersSchema = z.object({
  country: z.array(short),
  year: z.array(short),
  denomination: z.array(short),
  initial: z.array(z.object({ placeId: id, path: z.array(short) })),
})
export type CoinFilters = z.infer<typeof coinFiltersSchema>
export const coinPageSchema = cursorResponseSchema(
  z.object({
    id,
    number: z.number(),
    title: short,
    ...description,
    original: z.boolean().nullable(),
    createdAt: z.string(),
    location: z.object({ ...location, path: z.array(z.string()) }).nullable(),
    cover: photo.nullable(),
    front: photo.nullable(),
    back: photo.nullable(),
  })
).extend({ total: z.number().optional() })
export type CoinPage = z.infer<typeof coinPageSchema>
export type CoinGalleryQuery = z.infer<typeof coinGallerySchema>
export const coinPreviewSchema = z.object({ preview: z.boolean() })

export const coinTargetSchema = z.strictObject({
  kind: batch.kind,
  placeId: id.optional(),
  coinId: id.optional(),
})
export type CoinTarget = z.infer<typeof coinTargetSchema>
