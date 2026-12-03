import { type ReactElement, useCallback, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { DownloadIcon, FileTextIcon, ImageIcon, XIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from '@/shared/ui/attachment'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog'
import { Skeleton } from '@/shared/ui/skeleton'

import { useCloseRequest } from './use-close-request'
import { usePrivateAttachmentUrl } from './use-private-attachment-url'

const AttachmentPhoto = dynamic(
  () => import('./attachment-photo').then((module) => module.AttachmentPhoto),
  {
    loading: PhotoLoading,
  }
)

type Props = {
  file: FinanceAttachmentInfo
  owner: QueryOwner
  operationId: string
  remove: () => void
  files?: readonly FinanceAttachmentInfo[]
}

export function StoredAttachmentCard({ file, files, owner, operationId, remove }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const Icon = file.contentType.startsWith('image/') ? ImageIcon : FileTextIcon
  const details = attachmentDetails(file, locale, t)
  return (
    <Attachment className="w-full flex-nowrap">
      <AttachmentMedia>
        <Icon aria-hidden="true" />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle title={file.name}>{file.name}</AttachmentTitle>
        <AttachmentDescription>{details}</AttachmentDescription>
      </AttachmentContent>
      <StoredAttachmentViewer
        file={file}
        files={files}
        owner={owner}
        operationId={operationId}
        trigger={<AttachmentTrigger aria-label={t('previewFile', { name: file.name })} />}
      />
      <AttachmentActions>
        <AttachmentAction
          type="button"
          className="size-11"
          aria-label={t('removeFile', { name: file.name })}
          onClick={remove}
        >
          <XIcon aria-hidden="true" />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  )
}

function attachmentDetails(
  file: FinanceAttachmentInfo,
  locale: string,
  t: ReturnType<typeof useTranslations<'financePreview'>>
) {
  return t('attachmentDetails', {
    type: file.contentType.split('/')[1]?.toUpperCase() ?? t('files'),
    size: new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'kilobyte',
      maximumFractionDigits: 1,
    }).format(file.sizeBytes / 1000),
  })
}

export function StoredAttachmentViewer({
  file: initialFile,
  files,
  owner,
  operationId,
  trigger,
}: Omit<Props, 'remove'> & { trigger: ReactElement }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState<number>()
  const [photo, setPhoto] = useState<{ id: string; url: string }>()
  const image = initialFile.contentType.startsWith('image/')
  const photos = useMemo(() => {
    const images = files?.filter((item) => item.contentType.startsWith('image/')) ?? []
    return images.some((item) => item.id === initialFile.id) ? images : [initialFile]
  }, [files, initialFile])
  const firstIndex = photos.findIndex((item) => item.id === initialFile.id)
  const file = image ? (photos[index ?? firstIndex] ?? initialFile) : initialFile
  const resource = usePrivateAttachmentUrl(owner, operationId, initialFile.id)
  const updatePhoto = useCallback((id: string, url: string) => {
    setPhoto((previous) => (previous?.id === id && previous.url === url ? previous : { id, url }))
  }, [])

  function changeOpen(next: boolean) {
    if (next === open) return
    if (next && !image) resource.load()
    if (!next) {
      resource.clear()
      setPhoto(undefined)
      setIndex(undefined)
    }
    setOpen(next)
  }
  useCloseRequest(open && 'attachment-preview', () => changeOpen(false))
  const details = attachmentDetails(file, locale, t)
  const downloadUrl = photo?.id === file.id ? photo.url : ''
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent
        backdrop={{ forceRender: true, className: 'bg-black/70' }}
        showCloseButton={false}
        className={
          image
            ? 'dark h-dvh max-w-none grid-rows-[auto_minmax(0,1fr)_auto] gap-1 rounded-none bg-background px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] text-foreground ring-0 sm:max-w-none sm:px-5'
            : 'max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-2xl'
        }
      >
        <div className="flex min-w-0 items-center gap-2 px-1">
          <DialogHeader className="min-w-0 flex-1 gap-1">
            <DialogTitle className="truncate py-0.5" title={file.name}>
              {file.name}
            </DialogTitle>
            <DialogDescription>{details}</DialogDescription>
          </DialogHeader>
          {image && downloadUrl && (
            <Button
              nativeButton={false}
              variant="ghost"
              size="icon"
              className="size-11"
              render={<a href={downloadUrl} download={file.name} />}
              aria-label={t('downloadAttachment')}
              title={t('downloadAttachment')}
            >
              <DownloadIcon />
            </Button>
          )}
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={t('close')}
              />
            }
          >
            <XIcon />
          </DialogClose>
        </div>
        {open &&
          (image ? (
            <AttachmentPhoto
              files={photos}
              index={index ?? firstIndex}
              owner={owner}
              operationId={operationId}
              onView={setIndex}
              onResource={updatePhoto}
            />
          ) : (
            <StoredPreview url={resource.url} error={resource.error} />
          ))}
      </DialogContent>
    </Dialog>
  )
}

function StoredPreview({ url, error }: { url: string; error: unknown }) {
  const t = useTranslations('financePreview')
  if (error) return <ApiErrorAlert error={error} />
  if (!url) return <Skeleton className="h-8 w-40" aria-hidden="true" />
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="justify-self-start text-sm font-medium underline"
    >
      {t('openAttachment')}
    </a>
  )
}

function PhotoLoading() {
  return (
    <div aria-busy="true" className="grid min-h-0 place-items-center">
      <Skeleton aria-hidden="true" className="aspect-square w-1/3 max-w-xs" />
    </div>
  )
}
