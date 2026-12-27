'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { ImageSlide } from 'yet-another-react-lightbox'

import { getErrorStatus } from '@/shared/api/errors'
import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { PhotoZoom } from '@/shared/ui/photo-zoom'

import { usePrivateAttachmentUrl } from './use-private-attachment-url'

type PhotoGalleryProps = {
  files: readonly FinanceAttachmentInfo[]
  index: number
  owner: QueryOwner
  operationId: string
  onView: (index: number) => void
}

export function AttachmentPhoto({ files, index, owner, operationId, onView }: PhotoGalleryProps) {
  return (
    <PhotoZoom
      files={files}
      index={index}
      onView={onView}
      renderImage={({ id, ...props }) => {
        const file = files.find((f) => f.id === id)
        return file ? (
          <PrivatePhoto key={id} {...props} file={file} owner={owner} operationId={operationId} />
        ) : null
      }}
    />
  )
}
function PrivatePhoto({
  file,
  offset,
  zoomed,
  width,
  height,
  owner,
  operationId,
}: {
  file: FinanceAttachmentInfo
  offset: number
  zoomed: boolean
  width: number
  height: number
} & Pick<PhotoGalleryProps, 'owner' | 'operationId'>) {
  const t = useTranslations('financePreview')
  const medium = usePrivateAttachmentUrl(owner, operationId, file.id, 'medium', true)
  const original = usePrivateAttachmentUrl(owner, operationId, file.id, undefined, true)
  const small = usePrivateAttachmentUrl(owner, operationId, file.id, 'small')
  const smallPhoto = useDecodedPhoto(small.url)
  const mediumPhoto = useDecodedPhoto(medium.url)
  const originalPhoto = useDecodedPhoto(original.url)
  const loadSmall = useEffectEvent(() => small.loadOnce())
  const loadMedium = useEffectEvent(() => medium.loadOnce())
  const loadOriginal = useEffectEvent(() => original.loadOnce())
  const active = offset === 0
  const missingMedium = getErrorStatus(medium.error) === 404 || mediumPhoto.failed
  const needsOriginal = active && (zoomed || missingMedium)
  useEffect(() => {
    if (active) {
      loadSmall()
      loadMedium()
      return
    }
    const timer = setTimeout(() => loadSmall(), offset > 0 ? 450 : 850)
    return () => clearTimeout(timer)
  }, [active, offset, file.id])
  useEffect(() => {
    if (needsOriginal) loadOriginal()
  }, [file.id, needsOriginal])

  const url = originalPhoto.url || mediumPhoto.url || smallPhoto.url
  const failure = original.error ?? (missingMedium ? undefined : medium.error)
  if (!url && originalPhoto.failed && !failure)
    return (
      <p role="alert" className="mx-14 max-w-md text-sm text-muted-foreground">
        {t('photoUnreadable')}
      </p>
    )
  if (!url && failure)
    return (
      <div className="mx-14 max-w-md">
        <ApiErrorAlert error={failure} />
      </div>
    )
  if (!url) return <div aria-busy={active} className="size-full" />
  return (
    <ImageSlide
      slide={{ src: url, alt: file.name }}
      offset={active ? 0 : undefined}
      rect={{ width, height }}
      imageFit="contain"
      style={{
        width: '100%',
        height: '100%',
        maxWidth: '100%',
        maxHeight: '100%',
        objectFit: 'contain',
      }}
      render={{ iconLoading: () => null }}
    />
  )
}

function useDecodedPhoto(url: string) {
  const [result, setResult] = useState<{ url: string; failed: boolean }>()
  useEffect(() => {
    if (!url) return
    const photo = new Image()
    let current = true
    photo.src = url
    void photo.decode().then(
      () => {
        if (current) setResult({ url, failed: false })
      },
      () => {
        if (current) setResult({ url, failed: true })
      }
    )
    return () => {
      current = false
    }
  }, [url])
  const failed = result?.url === url && result.failed
  return { url: result?.url === url && !failed ? url : '', failed }
}
