import { cache } from 'react'
import { portalAccessSchema } from '@amcore/shared'

import { requireSession } from '@/shared/api/bff/dal'
import { fetchBackend } from '@/shared/api/server'

import 'server-only'

export const loadPortalAccess = cache(async () => {
  await requireSession()
  const result = await fetchBackend('/api/v1/portal/access', portalAccessSchema, {
    auth: 'required',
    cache: 'no-store',
  })
  if (result.status !== 'success') throw new Error('Portal access unavailable')
  return result.data
})
