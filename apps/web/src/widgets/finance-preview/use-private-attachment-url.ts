import { useEffect, useRef, useState } from 'react'

import type { QueryOwner } from '@/shared/api/query-session'

import { downloadAttachment } from './attachments-api'

import 'client-only'

export function usePrivateAttachmentUrl(
  owner: QueryOwner,
  operationId: string,
  attachmentId: string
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

  function load(id = attachmentId) {
    clear()
    const controller = new AbortController()
    request.current = controller
    void downloadAttachment(owner, operationId, id, controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return
        objectUrl.current = URL.createObjectURL(blob)
        setUrl(objectUrl.current)
      },
      (failure: unknown) => {
        if (!controller.signal.aborted) setError(failure)
      }
    )
  }
  return { url, error, load, clear }
}
