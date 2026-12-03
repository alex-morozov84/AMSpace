'use client'

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { ChevronLeftIcon, ChevronRightIcon, MinusIcon, PlusIcon, ScanIcon } from 'lucide-react'
import Lightbox, { ImageSlide, type ZoomRef } from 'yet-another-react-lightbox'
import Inline from 'yet-another-react-lightbox/plugins/inline'
import Zoom from 'yet-another-react-lightbox/plugins/zoom'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { usePrivateAttachmentUrl } from './use-private-attachment-url'

import 'yet-another-react-lightbox/styles.css'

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
  onResource: (id: string, url: string) => void
}

const maxScale = 4

export function AttachmentPhoto({
  files,
  index,
  owner,
  operationId,
  onView,
  onResource,
}: PhotoGalleryProps) {
  const t = useTranslations('financePreview')
  const controls = useRef<ZoomRef>(null)
  const [scale, setScale] = useState(1)
  const slides = useMemo(
    () => files.map((file): PhotoSlide => ({ type: 'privatePhoto', file })),
    [files]
  )

  return (
    <>
      <div className="min-h-0 min-w-0">
        <Lightbox
          styles={{ container: { backgroundColor: 'transparent' } }}
          plugins={[Inline, Zoom]}
          slides={slides}
          index={index}
          carousel={{ finite: true, preload: 1, imageFit: 'contain', spacing: '8%' }}
          animation={{ swipe: 320, navigation: 280 }}
          labels={{
            Previous: t('previousPhoto'),
            Next: t('nextPhoto'),
            Carousel: t('photoCarousel'),
            'Photo gallery': t('photoGallery'),
            Slide: t('photoSlide'),
            '{index} of {total}': t('photoPosition', { index: '{index}', total: '{total}' }),
          }}
          controller={{ closeOnEscape: false, touchAction: 'none' }}
          zoom={{
            ref: controls,
            maxZoom: maxScale,
            supports: ['privatePhoto'],
            scrollToZoom: true,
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
                  active={offset === 0}
                  onResource={onResource}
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
          onClick={() => controls.current?.zoomOut()}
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
          onClick={() => controls.current?.zoomIn()}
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
  active,
  onResource,
  width,
  height,
  owner,
  operationId,
}: {
  file: FinanceAttachmentInfo
  active: boolean
  width: number
  height: number
} & Pick<PhotoGalleryProps, 'owner' | 'operationId' | 'onResource'>) {
  const resource = usePrivateAttachmentUrl(owner, operationId, file.id)
  const loadPhoto = useEffectEvent(() => resource.load())
  useEffect(() => {
    loadPhoto()
  }, [file.id])
  useEffect(() => {
    if (active) onResource(file.id, resource.url)
  }, [active, file.id, onResource, resource.url])

  if (resource.error)
    return (
      <div className="mx-14 max-w-md">
        <ApiErrorAlert error={resource.error} />
      </div>
    )
  if (!resource.url) return <Skeleton className="aspect-square w-1/3 max-w-xs" />
  return (
    <ImageSlide
      slide={{ src: resource.url, alt: file.name }}
      offset={active ? 0 : undefined}
      rect={{ width, height }}
      imageFit="contain"
    />
  )
}
