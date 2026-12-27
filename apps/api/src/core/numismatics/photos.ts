import { createHash } from 'node:crypto'

import { COIN_MAX_BYTES } from '@amcore/shared'

import { BadRequestException } from '../../common/exceptions/index.js'
import {
  assertSourceAllowed,
  buildDerivativeKey,
  type ImageProcessor,
  MEDIA_PRESETS,
  type ProcessImageInput,
} from '../../infrastructure/media/index.js'

export const sourceKey = (ownerId: string, id: string): string =>
  'coin-originals/' + ownerId + '/' + id
export function preview(ownerId: string, id: string): ProcessImageInput {
  return {
    ownerId,
    sourceKey: sourceKey(ownerId, id),
    version: 'coin-' + id,
    preset: 'private-attachment',
    visibility: 'private',
    maxSourceBytes: COIN_MAX_BYTES,
  } as const
}
export function photoKey(ownerId: string, id: string, variant: string): string {
  if (variant === 'original') return sourceKey(ownerId, id)
  const preset = MEDIA_PRESETS['private-attachment']
  return buildDerivativeKey({
    ...preview(ownerId, id),
    keyspace: preset.keyspace,
    variant,
    format: 'webp',
  })
}
export async function inspect(
  processor: ImageProcessor,
  bytes: Buffer
): Promise<{ format: string; width: number; height: number; orientation: number; hash: string }> {
  try {
    const info = await processor.inspect(bytes)
    const preset = MEDIA_PRESETS['private-attachment']
    assertSourceAllowed(info, preset.sourcePolicy)
    // Force a decode before accepting the original. Metadata alone accepts truncated files.
    await processor.process(bytes, preset.derivatives[0]!)
    return {
      format: info.format,
      width: info.width,
      height: info.height,
      orientation: info.orientation ?? 1,
      hash: createHash('sha256').update(bytes).digest('hex'),
    }
  } catch {
    throw new BadRequestException('Unsupported or damaged image')
  }
}
