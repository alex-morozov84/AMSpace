import { ApiNetworkError } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { uploadAttachment } from './attachments-api'
import { saveOperation } from './journal-api'
import type { Operation } from './model'
import { persistOfflineOperation } from './offline-operations'

import 'client-only'

export class OfflineSaveError extends Error {}

async function saveLocally(owner: QueryOwner, row: Operation, operationSaved = false) {
  try {
    await persistOfflineOperation(owner, row, operationSaved)
  } catch (cause) {
    throw new OfflineSaveError('Unable to save the finance operation on this device', { cause })
  }
  return { local: true as const }
}

export async function saveJournalEntry(owner: QueryOwner, row: Operation, editing: boolean) {
  if (!editing && !navigator.onLine) return saveLocally(owner, row)

  let saved
  try {
    saved = await saveOperation(owner, row, editing)
  } catch (error) {
    if (editing || !(error instanceof ApiNetworkError)) throw error
    return saveLocally(owner, row)
  }

  let error: unknown
  const uploaded: string[] = []
  for (const attachment of row.files) {
    if (!attachment.file || !attachment.id) continue
    try {
      await uploadAttachment(owner, saved.id, attachment.id, attachment.file)
      uploaded.push(attachment.id)
    } catch (failure) {
      error ??= failure
    }
  }

  if (!editing && error instanceof ApiNetworkError) {
    try {
      return await saveLocally(
        owner,
        {
          ...row,
          files: row.files.filter(({ id }) => !id || !uploaded.includes(id)),
        },
        true
      )
    } catch (localError) {
      error = localError
    }
  }
  return { local: false as const, saved, error, uploaded }
}
