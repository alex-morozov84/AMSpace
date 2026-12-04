import { useEffect, useRef, useState } from 'react'
import type { FinanceAttachmentVariant } from '@amcore/shared'

import { getRetryAfterMs } from '@/shared/api/errors'
import { retryRateLimitedRead } from '@/shared/api/query-client'
import type { QueryOwner } from '@/shared/api/query-session'

import { downloadAttachment } from './attachments-api'

import 'client-only'

export function usePrivateAttachmentUrl(
  owner: QueryOwner,
  operationId: string,
  attachmentId: string,
  variant?: FinanceAttachmentVariant,
  retryRead = false
) {
  const request = useRef<AbortController>(null)
  const objectUrl = useRef('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState<unknown>()

  useEffect(
    () => () => {
      request.current?.abort()
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    []
  )

  function clear() {
    request.current?.abort()
    request.current = null
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = ''
    setUrl('')
    setError(undefined)
  }

  function load(id = attachmentId, onLoad?: (url: string) => void) {
    clear()
    const controller = new AbortController()
    request.current = controller
    function attempt(failureCount: number) {
      void downloadAttachment(owner, operationId, id, controller.signal, variant).then(
        (blob) => {
          if (controller.signal.aborted) return
          objectUrl.current = URL.createObjectURL(blob)
          setUrl(objectUrl.current)
          onLoad?.(objectUrl.current)
        },
        (failure: unknown) => {
          if (controller.signal.aborted) return
          if (!retryRead || !retryRateLimitedRead(failureCount, failure)) {
            setError(failure)
            return
          }
          const retry = setTimeout(
            () => {
              controller.signal.removeEventListener('abort', cancel)
              attempt(failureCount + 1)
            },
            getRetryAfterMs(failure) ?? 1000 * 2 ** failureCount
          )
          const cancel = () => clearTimeout(retry)
          controller.signal.addEventListener('abort', cancel, { once: true })
        }
      )
    }
    queueMicrotask(() => {
      if (!controller.signal.aborted) attempt(0)
    })
  }
  function loadOnce() {
    if (!request.current || request.current.signal.aborted) load()
  }

  return { url, error, load, loadOnce, clear }
}
