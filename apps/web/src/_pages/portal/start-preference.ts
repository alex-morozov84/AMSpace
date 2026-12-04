import { createHash } from 'node:crypto'

import { cookies } from 'next/headers'
import { type PortalApp, portalAppSchema } from '@amcore/shared'

import { requireSession } from '@/shared/api/bff/dal'

import { loadPortalAccess } from './access'

import 'server-only'

function preferenceCookie(userId: string) {
  const account = createHash('sha256').update(userId).digest('base64url').slice(0, 22)
  return `amspace_start_app_${account}`
}

export async function readStartApplication(userId: string, apps: PortalApp[]) {
  const store = await cookies()
  const choice = portalAppSchema.safeParse(store.get(preferenceCookie(userId))?.value)
  return choice.success && apps.includes(choice.data) ? choice.data : 'list'
}

export async function saveStartApplication(expectedUserId: string, choice: string) {
  'use server'

  const { user } = await requireSession()
  if (user.id !== expectedUserId) return false
  const { apps } = await loadPortalAccess()
  if (apps.length < 2) return false
  const store = await cookies()
  const key = preferenceCookie(user.id)

  if (choice === 'list') {
    store.delete(key)
    return true
  }
  const parsed = portalAppSchema.safeParse(choice)
  if (!parsed.success || !apps.includes(parsed.data)) return false
  store.set(key, parsed.data, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 365 * 24 * 60 * 60,
  })
  return true
}
