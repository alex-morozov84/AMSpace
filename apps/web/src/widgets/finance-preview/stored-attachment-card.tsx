import { type ReactElement, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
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
  const details = attachmentDetails(file, locale, t)
  return (
    <Attachment className="w-full flex-nowrap">
      <AttachmentMedia>
        {file.contentType.startsWith('image/') ? (
          <StoredPhotoThumbnail key={file.id} owner={owner} operationId={operationId} file={file} />
        ) : (
          <FileTextIcon aria-hidden="true" />
        )}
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
  const image = initialFile.contentType.startsWith('image/')
  const photos = useMemo(() => {
    const images = files?.filter((item) => item.contentType.startsWith('image/')) ?? []
    return images.some((item) => item.id === initialFile.id) ? images : [initialFile]
  }, [files, initialFile])
  const firstIndex = photos.findIndex((item) => item.id === initialFile.id)
  const file = image ? (photos[index ?? firstIndex] ?? initialFile) : initialFile
  const resource = usePrivateAttachmentUrl(owner, operationId, initialFile.id)
  function changeOpen(next: boolean) {
    if (next === open) return
    if (next && !image) resource.load()
    if (!next) {
      resource.clear()
      setIndex(undefined)
    }
    setOpen(next)
  }
  useCloseRequest(open && 'attachment-preview', () => changeOpen(false))
  const details = attachmentDetails(file, locale, t)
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
          {open && image && (
            <OriginalDownload key={file.id} file={file} owner={owner} operationId={operationId} />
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
            />
          ) : (
            <StoredPreview url={resource.url} error={resource.error} />
          ))}
      </DialogContent>
    </Dialog>
  )
}

type FileProps = Pick<Props, 'file' | 'owner' | 'operationId'>

function StoredPhotoThumbnail({ file, owner, operationId }: FileProps) {
  const marker = useRef<HTMLDivElement>(null)
  const resource = usePrivateAttachmentUrl(owner, operationId, file.id, 'small')
  const load = useEffectEvent(() => resource.load())
  useEffect(() => {
    const node = marker.current
    if (!node || file.previewStatus === 'pending' || file.previewStatus === 'unavailable') return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      load()
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [file.id, file.previewStatus])

  return (
    <div ref={marker} className="grid size-full place-items-center overflow-hidden rounded-sm">
      {resource.url ? (
        <Image
          unoptimized
          src={resource.url}
          alt=""
          width={32}
          height={32}
          className="size-full object-contain"
        />
      ) : (
        <ImageIcon aria-hidden="true" />
      )}
    </div>
  )
}

function OriginalDownload({ file, owner, operationId }: FileProps) {
  const t = useTranslations('financePreview')
  const resource = usePrivateAttachmentUrl(owner, operationId, file.id)
  const [pending, setPending] = useState(false)
  const downloading = pending && !resource.error
  return (
    <>
      {resource.error ? <ApiErrorAlert error={resource.error} /> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11"
        disabled={downloading}
        aria-label={t('downloadAttachment')}
        title={t('downloadAttachment')}
        onClick={() => {
          setPending(true)
          resource.load(file.id, (url) => {
            const link = document.createElement('a')
            link.href = url
            link.download = file.name
            link.click()
            setPending(false)
          })
        }}
      >
        <DownloadIcon />
      </Button>
    </>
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
  return <div aria-busy="true" className="min-h-0" />
}
