import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { useQueryClient } from '@tanstack/react-query'

import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { toast } from '@/shared/ui/toast'

import { downloadAttachment } from './attachments-api'
import type { Operation } from './model'

import 'client-only'

export function useStoredFileDownload(owner: QueryOwner) {
  const client = useQueryClient()
  const t = useTranslations('financePreview')

  return (row: Operation, file: FinanceAttachmentInfo) => {
    const session = captureQuerySession(client)
    const controller = new AbortController()
    void downloadAttachment(owner, row.id, file.id, controller.signal).then(
      (blob) => {
        if (!isCurrentQuerySession(client, session)) return
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = file.name
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      },
      () => {
        if (isCurrentQuerySession(client, session))
          toast.add({ type: 'error', title: t('attachmentDownloadFailed') })
      }
    )
  }
}
