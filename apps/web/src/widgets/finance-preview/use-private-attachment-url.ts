import { useEffect, useState } from 'react'

import type { QueryOwner } from '@/shared/api/query-session'

import { downloadAttachment } from './attachments-api'

import 'client-only'

export function usePrivateAttachmentUrl(
  owner: QueryOwner,
  operationId: string,
  attachmentId: string
) {
  const { contextSession, userId } = owner
  const [url, setUrl] = useState('')
  const [error, setError] = useState<unknown>()
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    void downloadAttachment(
      { contextSession, userId },
      operationId,
      attachmentId,
      controller.signal
    ).then(
      (blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      },
      (failure: unknown) => {
        if (!controller.signal.aborted) setError(failure)
      }
    )
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [contextSession, userId, operationId, attachmentId])
  return { url, error }
}
