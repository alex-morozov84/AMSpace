'use client'

import type { Ref } from 'react'
import { useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronLeftIcon, ChevronRightIcon, MinusIcon, PlusIcon, ScanIcon } from 'lucide-react'
import Lightbox, { type ZoomRef } from 'yet-another-react-lightbox'
import Inline from 'yet-another-react-lightbox/plugins/inline'
import Zoom from 'yet-another-react-lightbox/plugins/zoom'

import { Button } from '@/shared/ui/button'

import 'yet-another-react-lightbox/styles.css'
import styles from './photo-zoom.module.css'

type PhotoSlide = { type: 'privatePhoto'; file: { id: string } }
declare module 'yet-another-react-lightbox' {
  interface SlideTypes {
    privatePhoto: PhotoSlide
  }
}

type ZoomImage = { id: string; offset: number; zoomed: boolean; width: number; height: number }
type Props = {
  stageRef?: Ref<HTMLDivElement>
  files: readonly { id: string }[]
  index: number
  onView: (index: number) => void
  renderImage: (image: ZoomImage) => React.ReactNode
}
const maxScale = 4

export function PhotoZoom({ stageRef, files, index, renderImage, onView }: Props) {
  const t = useTranslations('common')
  const controls = useRef<ZoomRef>(null)
  const [initialIndex] = useState(index)
  const [scale, setScale] = useState(1)
  const slides = useMemo(
    () => files.map((file): PhotoSlide => ({ type: 'privatePhoto', file })),
    [files]
  )

  return (
    <>
      <div ref={stageRef} className={styles.stage}>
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
              slide.type === 'privatePhoto' &&
              renderImage({
                id: slide.file.id,
                offset,
                zoomed: offset === 0 && scale > 1,
                width: rect.width,
                height: rect.height,
              }),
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
