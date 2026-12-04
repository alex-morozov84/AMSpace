import { FINANCE_ATTACHMENT_MAX_BYTES } from '@amcore/shared'

import type { MediaPreset, MediaPresetName } from '../media.types.js'

import { AVATAR_DERIVATIVES, AVATAR_SOURCE_POLICY } from './avatar.preset.js'

/**
 * Registry of named presets the `MediaService` can produce. A preset bundles the
 * derivative set, the source acceptance policy, and the object-key namespace.
 * New media features add an entry here (and a `MediaPresetName` member).
 */
const privateAttachmentSizes = { small: 256, medium: 1600 } as const
const privateAttachmentQuality = 82

export const MEDIA_PRESETS: Record<MediaPresetName, MediaPreset> = {
  avatar: {
    name: 'avatar',
    keyspace: 'avatars',
    derivatives: AVATAR_DERIVATIVES,
    sourcePolicy: AVATAR_SOURCE_POLICY,
  },
  'private-attachment': {
    name: 'private-attachment',
    keyspace: 'private-attachment-previews',
    sourcePolicy: { allowedFormats: ['jpeg', 'png', 'webp'], allowAnimated: false },
    maxSourceBytes: FINANCE_ATTACHMENT_MAX_BYTES,
    privateOnly: true,
    derivatives: Object.entries(privateAttachmentSizes).map(([name, maxSide]) => ({
      name,
      width: maxSide,
      height: maxSide,
      fit: 'inside',
      withoutEnlargement: true,
      format: 'webp',
      quality: privateAttachmentQuality,
    })),
  },
}
