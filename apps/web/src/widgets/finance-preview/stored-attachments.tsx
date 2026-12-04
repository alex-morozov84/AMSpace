import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Skeleton } from '@/shared/ui/skeleton'
import { toast } from '@/shared/ui/toast'

import { attachmentQueryKey, deleteAttachment, listAttachments } from './attachments-api'
import { financeKey } from './journal-api'
import { StoredAttachmentCard } from './stored-attachment-card'
import { useCloseRequest } from './use-close-request'

export function StoredAttachments({
  owner,
  operationId,
  initialFiles,
}: {
  owner: QueryOwner
  operationId: string
  initialFiles?: FinanceAttachmentInfo[]
}) {
  const t = useTranslations('financePreview')
  const client = useQueryClient()
  const key = attachmentQueryKey(owner, operationId)
  const [confirm, setConfirm] = useState<FinanceAttachmentInfo>()
  const query = useQuery({
    queryKey: key,
    placeholderData: initialFiles === undefined ? undefined : { items: initialFiles },
    queryFn: ({ signal }) => listAttachments(owner, operationId, signal),
    refetchInterval: (query) =>
      query.state.status === 'success' &&
      query.state.data?.items.some((file) => file.previewStatus === 'pending')
        ? 5000
        : false,
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteAttachment(owner, operationId, id),
    onMutate: () => captureQuerySession(client),
    onSuccess: (_result, id, captured) => {
      if (!isCurrentQuerySession(client, captured)) return
      client.setQueryData<typeof query.data>(
        key,
        (previous) => previous && { items: previous.items.filter((item) => item.id !== id) }
      )
      void client.invalidateQueries({ queryKey: key })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'operations'] })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'trips'] })
      void client.invalidateQueries({ queryKey: [...financeKey(owner), 'comparison'] })
      setConfirm(undefined)
      toast.add({ type: 'success', title: t('attachmentRemoved') })
    },
  })
  useCloseRequest(Boolean(confirm) && 'stored-file-confirmation', () => {
    if (!remove.isPending) setConfirm(undefined)
  })
  if (!query.data && !query.isError) return <Skeleton className="size-12" aria-hidden="true" />
  return (
    <>
      <ApiErrorAlert error={query.error} />
      {query.data?.items.map((file) => (
        <StoredAttachmentCard
          key={file.id}
          file={file}
          files={query.data.items}
          owner={owner}
          operationId={operationId}
          remove={() => {
            remove.reset()
            setConfirm(file)
          }}
        />
      ))}
      <ApiErrorAlert error={remove.error} />
      {confirm && (
        <ConfirmDialog
          open
          backdrop={{ forceRender: true }}
          onOpenChange={(open) => {
            if (!open && !remove.isPending) setConfirm(undefined)
          }}
          title={<span className="block truncate">{t('removeFile', { name: confirm.name })}</span>}
          description={t('removeStoredFileHint')}
          confirmLabel={t('delete')}
          cancelLabel={t('cancel')}
          variant="destructive"
          onConfirm={() => {
            if (!remove.isPending) remove.mutate(confirm.id)
          }}
        />
      )}
    </>
  )
}
