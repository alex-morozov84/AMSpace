import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import type { CoinImage } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'
import { ImageSlide } from 'yet-another-react-lightbox'

import { apiClient } from '@/shared/api'
import { personalKey, type QueryOwner } from '@/shared/api/query-session'
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog'
import { PhotoZoom } from '@/shared/ui/photo-zoom'
import { Skeleton } from '@/shared/ui/skeleton'

import { headersFor } from './use-archive'

type Slide = { width: number; height: number; offset: number; zoomed: boolean }
export function Photo({
  owner,
  file,
  slide,
}: {
  owner: QueryOwner
  file: CoinImage
  slide?: Slide
}) {
  const t = useTranslations('coins')
  const variant = !file.preview || slide?.zoomed ? 'original' : slide ? 'medium' : 'small'
  const { data, error } = useQuery({
    queryKey: [...personalKey(owner), 'coin-image', file.id, variant],
    queryFn: ({ signal }) =>
      apiClient.getBlob('/numismatics/photos/' + file.id + '/' + variant, {
        headers: headersFor(owner),
        signal,
      }),
    gcTime: 0,
    retry: false,
  })
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!data) return
    const src = URL.createObjectURL(data)
    const image = new window.Image()
    image.onload = () => setUrl(src)
    image.src = src
    return () => {
      image.onload = null
      URL.revokeObjectURL(src)
    }
  }, [data])
  const alt = t(file.role ?? 'photo')
  if (error) return <span role="alert">{t('unavailable')}</span>
  if (!url) return <Skeleton className="aspect-square w-full" />
  if (slide)
    return (
      <ImageSlide
        slide={{ src: url, alt }}
        rect={{ width: slide.width, height: slide.height }}
        offset={slide.offset === 0 ? 0 : undefined}
        imageFit="contain"
      />
    )
  return (
    <Image
      src={url}
      alt={alt}
      width={256}
      height={256}
      unoptimized
      className="aspect-square w-full rounded-lg bg-muted object-contain"
    />
  )
}
export function Photos({ files, owner }: { files: CoinImage[]; owner: QueryOwner }) {
  const [index, setIndex] = useState<number>()
  const t = useTranslations('coins')
  if (!files.length) return null
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {files.map((file, i) => (
        <button
          type="button"
          className="min-w-0 cursor-zoom-in space-y-1 text-sm"
          key={file.id}
          onClick={() => setIndex(i)}
        >
          <Photo owner={owner} file={file} />
          <span>{t(file.role ?? 'photo')}</span>
        </button>
      ))}
      <Dialog
        open={index !== undefined}
        onOpenChange={(open) => {
          if (!open) setIndex(undefined)
        }}
      >
        <DialogContent
          closeLabel={t('close')}
          className="h-[90dvh] grid-rows-[auto_1fr_auto] sm:max-w-5xl"
        >
          <DialogTitle>{t('photo')}</DialogTitle>
          {index !== undefined && (
            <PhotoZoom
              files={files}
              index={index}
              onView={setIndex}
              renderImage={(s) => {
                const file = files.find((f) => f.id === s.id)
                return file ? <Photo key={s.id} file={file} owner={owner} slide={s} /> : null
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
