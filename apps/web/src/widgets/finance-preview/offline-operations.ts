import { useEffect, useRef, useState } from 'react'
import { FINANCE_SOURCE_CONFLICT } from '@amcore/shared'
import { useQueryClient } from '@tanstack/react-query'

import { getErrorCode } from '@/shared/api/errors'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { financeOfflineRequest, offlineSessionTag } from '@/shared/lib/finance-offline/client'

import { uploadAttachment } from './attachments-api'
import { financeKey, saveOperation } from './journal-api'
import type { Operation } from './model'

import 'client-only'

type QueuedFile = { id: string; file: File }
type QueuedOperation = Omit<Operation, 'files'> & {
  files: QueuedFile[]
  operationSaved?: boolean
  sourceConflict?: boolean
}

export async function persistOfflineOperation(
  owner: QueryOwner,
  { files, ...operation }: Operation,
  operationSaved = false
) {
  const attachments = files.flatMap(({ id, file }) => (id && file ? [{ id, file }] : []))
  await financeOfflineRequest('enqueue', {
    ownerId: owner.userId,
    operation: { ...operation, files: attachments, operationSaved },
  })
}

async function sendOperation(
  owner: QueryOwner,
  operation: QueuedOperation,
  current: () => boolean
) {
  const { files, ...fields } = operation
  if (!operation.operationSaved) {
    await saveOperation(owner, { ...fields, files: [] }, false)
    if (!current()) return false
    operation = { ...operation, operationSaved: true }
    await financeOfflineRequest('replace', { ownerId: owner.userId, operation })
  }
  for (const { id, file } of files) {
    if (!current()) return false
    try {
      await uploadAttachment(owner, operation.id, id, file)
    } catch {
      continue
    }
    if (!current()) return false
    operation = { ...operation, files: operation.files.filter((item) => item.id !== id) }
    await financeOfflineRequest('replace', { ownerId: owner.userId, operation })
  }
  if (operation.files.length || !current()) return false
  await financeOfflineRequest('remove', { ownerId: owner.userId, id: operation.id })
  return true
}

export function useFinanceOffline({ contextSession, userId }: QueryOwner) {
  const client = useQueryClient()
  const send = useRef<() => void>(() => undefined)
  const [conflict, setConflict] = useState<QueuedOperation>()
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('indexedDB' in window)) return
    const owner = { contextSession, userId }
    const session = captureQuerySession(client)
    let done = false
    let busy = false
    const current = () => !done && isCurrentQuerySession(client, session)

    async function sync() {
      if (busy || !current()) return
      busy = true
      try {
        const waiting = await financeOfflineRequest<QueuedOperation[]>('list', { ownerId: userId })
        if (!current()) return
        let blocked = waiting.find((row) => row.sourceConflict)
        setConflict(blocked)
        if (!navigator.onLine || !waiting.length) return
        setSending(true)
        setFailed(false)
        let failures = 0
        for (const operation of waiting) {
          if (!current()) return
          if (operation.sourceConflict) continue
          try {
            if (!(await sendOperation(owner, operation, current))) failures += 1
          } catch (error) {
            if (
              current() &&
              !operation.operationSaved &&
              operation.source &&
              getErrorCode(error) === FINANCE_SOURCE_CONFLICT
            ) {
              const flagged = { ...operation, sourceConflict: true }
              await financeOfflineRequest('replace', { ownerId: userId, operation: flagged })
              blocked ??= flagged
              continue
            }
            failures += 1
          }
        }
        if (!current()) return
        setConflict(blocked)
        setFailed(failures > 0)
        void client.invalidateQueries({ queryKey: financeKey(owner) })
      } catch {
        if (current()) setFailed(true)
      } finally {
        busy = false
        if (current()) setSending(false)
      }
    }

    async function prepare() {
      await navigator.serviceWorker.ready
      const sessionTag = await offlineSessionTag(contextSession)
      if (!current()) return
      await financeOfflineRequest('trust', { ownerId: userId, sessionTag })
      await sync()
    }

    function onNetwork() {
      void prepare().catch(() => undefined)
    }

    send.current = onNetwork
    onNetwork()
    window.addEventListener('online', onNetwork)
    return () => {
      done = true
      window.removeEventListener('online', onNetwork)
      send.current = () => undefined
    }
  }, [client, contextSession, userId])

  async function resolve(id: string, source: Operation['source']) {
    const session = captureQuerySession(client)
    const rows = await financeOfflineRequest<QueuedOperation[]>('list', { ownerId: userId })
    const row = rows.find((item) => item.id === id && item.sourceConflict && !item.operationSaved)
    if (!row || !isCurrentQuerySession(client, session))
      throw new Error('Pending operation unavailable')
    await financeOfflineRequest('replace', {
      ownerId: userId,
      operation: { ...row, source, sourceConflict: false },
    })
    if (!isCurrentQuerySession(client, session)) return
    setConflict(undefined)
    send.current()
  }
  return { conflict, resolve, failed, sending, retry: () => send.current() }
}
