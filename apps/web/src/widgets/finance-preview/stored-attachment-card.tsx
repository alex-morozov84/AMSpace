import { useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { FileTextIcon, ImageIcon, XIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog'
import { Skeleton } from '@/shared/ui/skeleton'

import { useCloseRequest } from './use-close-request'
import { usePrivateAttachmentUrl } from './use-private-attachment-url'

type Props = {
  file: FinanceAttachmentInfo
  owner: QueryOwner
  operationId: string
  remove: () => void
}

export function StoredAttachmentCard({ file, owner, operationId, remove }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const resource = usePrivateAttachmentUrl(owner, operationId, file.id)
  function changeOpen(next: boolean) {
    if (next === open) return
    if (next) resource.load()
    else resource.clear()
    setOpen(next)
  }
  useCloseRequest(open && 'attachment-preview', () => changeOpen(false))
  const Icon = file.contentType.startsWith('image/') ? ImageIcon : FileTextIcon
  const details = t('attachmentDetails', {
    type: file.contentType.split('/')[1]?.toUpperCase() ?? t('files'),
    size: new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'kilobyte',
      maximumFractionDigits: 1,
    }).format(file.sizeBytes / 1000),
  })
  return (
    <div className="flex min-w-0 items-center gap-1 rounded-lg border border-line-soft bg-muted/40 p-2">
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              className="h-auto min-w-0 flex-1 justify-start px-1 text-start"
            />
          }
          title={t('previewFile', { name: file.name })}
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
            <Icon aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate">{file.name}</span>
            <span className="block text-xs text-muted-foreground">{details}</span>
          </span>
        </DialogTrigger>
        <DialogContent
          backdrop={{ forceRender: true, className: 'bg-black/40' }}
          closeLabel={t('close')}
          className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-2xl"
        >
          <DialogHeader className="min-w-0 pe-8">
            <DialogTitle className="truncate" title={file.name}>
              {file.name}
            </DialogTitle>
            <DialogDescription>{details}</DialogDescription>
          </DialogHeader>
          {open && <StoredPreview file={file} url={resource.url} error={resource.error} />}
        </DialogContent>
      </Dialog>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="max-sm:size-11"
        aria-label={t('removeFile', { name: file.name })}
        onClick={remove}
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  )
}

function StoredPreview({
  file,
  url,
  error,
}: {
  file: FinanceAttachmentInfo
  url: string
  error: unknown
}) {
  const t = useTranslations('financePreview')
  const image = file.contentType.startsWith('image/')
  if (error) return <ApiErrorAlert error={error} />
  if (!url)
    return (
      <div aria-busy="true">
        <Skeleton
          aria-hidden="true"
          className={image ? 'mx-auto aspect-[4/3] w-full max-w-sm' : 'h-8 w-40'}
        />
      </div>
    )
  return (
    <>
      {image && (
        <Image
          src={url}
          alt={file.name}
          width={640}
          height={800}
          unoptimized
          className="mx-auto max-h-[65dvh] w-auto max-w-full object-contain"
        />
      )}
      <a
        href={url}
        download={image ? file.name : undefined}
        target={image ? undefined : '_blank'}
        rel="noreferrer"
        className="justify-self-start text-sm font-medium underline"
      >
        {t(image ? 'downloadAttachment' : 'openAttachment')}
      </a>
    </>
  )
}
