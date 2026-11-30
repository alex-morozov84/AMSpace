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
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Skeleton } from '@/shared/ui/skeleton'
import { toast } from '@/shared/ui/toast'

import { Attachments } from './attachments'
import { attachmentQueryKey, deleteAttachment, listAttachments } from './attachments-api'
import { financeKey } from './journal-api'
import { usePrivateAttachmentUrl } from './use-private-attachment-url'

export function StoredAttachments({
  owner,
  operationId,
}: {
  owner: QueryOwner
  operationId: string
}) {
  const t = useTranslations('financePreview')
  const client = useQueryClient()
  const key = attachmentQueryKey(owner, operationId)
  const [confirm, setConfirm] = useState<FinanceAttachmentInfo>()
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => listAttachments(owner, operationId, signal),
    retry: false,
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
  if (query.isError) return <ApiErrorAlert error={query.error} />
  if (!query.data) return <Skeleton className="h-14 w-full" />
  return (
    <>
      {query.data.items.map((file) => (
        <StoredAttachment
          key={file.id}
          file={file}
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
          onOpenChange={(open) => {
            if (!open && !remove.isPending) setConfirm(undefined)
          }}
          title={<span className="block truncate">{t('removeFile', { name: confirm.name })}</span>}
          description={t('removeFileHint')}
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

function StoredAttachment({
  file,
  owner,
  operationId,
  remove,
}: {
  file: FinanceAttachmentInfo
  owner: QueryOwner
  operationId: string
  remove: () => void
}) {
  const t = useTranslations('financePreview')
  const [revealed, setRevealed] = useState(file.contentType.startsWith('image/'))
  if (!revealed)
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border p-2">
        <Button
          type="button"
          variant="link"
          className="min-w-0 justify-start"
          onClick={() => setRevealed(true)}
        >
          <span className="truncate">{file.name}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label={t('removeFile', { name: file.name })}
          onClick={remove}
        >
          ×
        </Button>
      </div>
    )
  return <FetchedAttachment file={file} owner={owner} operationId={operationId} remove={remove} />
}

function FetchedAttachment({
  file,
  owner,
  operationId,
  remove,
}: {
  file: FinanceAttachmentInfo
  owner: QueryOwner
  operationId: string
  remove: () => void
}) {
  const { url, error } = usePrivateAttachmentUrl(owner, operationId, file.id)
  if (error) return <ApiErrorAlert error={error} />
  if (!url) return <Skeleton className="h-14 w-full" />
  return (
    <Attachments
      files={[{ name: file.name, size: file.sizeBytes, type: file.contentType, url }]}
      remove={remove}
    />
  )
}
