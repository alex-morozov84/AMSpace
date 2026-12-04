'use client'

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { ChevronLeftIcon, ChevronRightIcon, MinusIcon, PlusIcon, ScanIcon } from 'lucide-react'
import Lightbox, { ImageSlide, type ZoomRef } from 'yet-another-react-lightbox'
import Inline from 'yet-another-react-lightbox/plugins/inline'
import Zoom from 'yet-another-react-lightbox/plugins/zoom'

import { getErrorStatus } from '@/shared/api/errors'
import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'

import { usePrivateAttachmentUrl } from './use-private-attachment-url'

import 'yet-another-react-lightbox/styles.css'
import styles from './attachment-photo.module.css'

type PhotoSlide = { type: 'privatePhoto'; file: FinanceAttachmentInfo }
declare module 'yet-another-react-lightbox' {
  interface SlideTypes {
    privatePhoto: PhotoSlide
  }
}

type PhotoGalleryProps = {
  files: readonly FinanceAttachmentInfo[]
  index: number
  owner: QueryOwner
  operationId: string
  onView: (index: number) => void
}

const maxScale = 4

export function AttachmentPhoto({ files, index, owner, operationId, onView }: PhotoGalleryProps) {
  const t = useTranslations('financePreview')
  const controls = useRef<ZoomRef>(null)
  const [initialIndex] = useState(index)
  const [scale, setScale] = useState(1)
  const slides = useMemo(
    () => files.map((file): PhotoSlide => ({ type: 'privatePhoto', file })),
    [files]
  )

  return (
    <>
      <div className={styles.stage}>
        <Lightbox
          styles={{ container: { backgroundColor: 'transparent' } }}
          plugins={[Inline, Zoom]}
          slides={slides}
          index={initialIndex}
          carousel={{ finite: true, preload: 1, imageFit: 'contain', spacing: 16 }}
          animation={{ swipe: 320, navigation: 280, zoom: 260 }}
          labels={{
            Previous: t('previousPhoto'),
            Next: t('nextPhoto'),
            Carousel: t('photoCarousel'),
            'Photo gallery': t('photoGallery'),
            Slide: t('photoSlide'),
            '{index} of {total}': t('photoPosition', { index: '{index}', total: '{total}' }),
          }}
          controller={{ closeOnEscape: false }}
          zoom={{
            ref: controls,
            maxZoom: maxScale,
            supports: ['privatePhoto'],
            scrollToZoom: true,
            wheelZoomDistanceFactor: 900,
            // A touch immediately after a pinch starts a pan.
            doubleTapDelay: 0,
            doubleClickMaxStops: 3,
          }}
          on={{
            view: ({ index }) => onView(index),
            zoom: ({ zoom }) => {
              if (zoom > maxScale) controls.current?.changeZoom(maxScale, true)
              setScale(Math.min(zoom, maxScale))
            },
          }}
          render={{
            buttonZoom: () => null,
            ...(files.length < 2
              ? { buttonPrev: () => null, buttonNext: () => null }
              : {
                  iconPrev: () => <ChevronLeftIcon />,
                  iconNext: () => <ChevronRightIcon />,
                }),
            slide: ({ slide, offset, rect }) =>
              slide.type === 'privatePhoto' && (
                <PrivatePhoto
                  key={slide.file.id}
                  file={slide.file}
                  owner={owner}
                  operationId={operationId}
                  offset={offset}
                  zoomed={offset === 0 && scale > 1}
                  width={rect.width}
                  height={rect.height}
                />
              ),
          }}
        />
      </div>
      <div className="flex items-center justify-center gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-11"
          aria-label={t('zoomOut')}
          disabled={scale <= 1}
          onClick={() => controls.current?.changeZoom(Math.max(1, scale - 0.25))}
        >
          <MinusIcon />
        </Button>
        <output className="w-14 text-center text-sm tabular-nums">
          {Math.round(scale * 100)}%
        </output>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-11"
          aria-label={t('zoomIn')}
          disabled={scale >= maxScale}
          onClick={() => controls.current?.changeZoom(Math.min(maxScale, scale + 0.25))}
        >
          <PlusIcon />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="ms-2 size-11"
          aria-label={t('zoomFit')}
          disabled={scale <= 1}
          onClick={() => controls.current?.changeZoom(1)}
        >
          <ScanIcon />
        </Button>
      </div>
    </>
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
