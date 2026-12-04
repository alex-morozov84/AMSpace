import {
  financeAttachmentListSchema,
  financeAttachmentSchema,
  type FinanceAttachmentVariant,
} from '@amcore/shared'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { financeKey, sessionHeaders } from './journal-api'

import 'client-only'

const path = (operation: string) =>
  '/finance/operations/' + encodeURIComponent(operation) + '/attachments'
const itemPath = (operation: string, id: string) => path(operation) + '/' + encodeURIComponent(id)

export const attachmentQueryKey = (owner: QueryOwner, operation: string) =>
  [...financeKey(owner), 'attachments', operation] as const

export async function listAttachments(owner: QueryOwner, operation: string, signal: AbortSignal) {
  return financeAttachmentListSchema.parse(
    await apiClient.get(path(operation), { headers: sessionHeaders(owner), signal })
  )
}

export async function uploadAttachment(
  owner: QueryOwner,
  operation: string,
  id: string,
  file: File
) {
  const payload = new FormData()
  payload.append('file', file)
  return financeAttachmentSchema.parse(
    await apiClient.putForm(itemPath(operation, id), payload, { headers: sessionHeaders(owner) })
  )
}

export function downloadAttachment(
  owner: QueryOwner,
  operation: string,
  id: string,
  signal: AbortSignal,
  variant?: FinanceAttachmentVariant
) {
  const url = variant ? itemPath(operation, id) + '?variant=' + variant : itemPath(operation, id)
  return apiClient.getBlob(url, { headers: sessionHeaders(owner), signal })
}

export function deleteAttachment(owner: QueryOwner, operation: string, id: string) {
  return apiClient.delete<void>(itemPath(operation, id), { headers: sessionHeaders(owner) })
}
