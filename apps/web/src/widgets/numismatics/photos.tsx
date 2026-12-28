import { createContext, useContext, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { type CoinImage, coinPreviewSchema } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'
import { Expand } from 'lucide-react'
import { ImageSlide } from 'yet-another-react-lightbox'

import { apiClient } from '@/shared/api'
import { retryRateLimitedRead } from '@/shared/api/query-client'
import { personalKey, type QueryOwner } from '@/shared/api/query-session'
import { cn } from '@/shared/lib/utils'
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog'
import { PhotoZoom } from '@/shared/ui/photo-zoom'
import { Skeleton } from '@/shared/ui/skeleton'
import { Timestamp } from '@/shared/ui/timestamp'

import { useBack } from './modal'
import { readIfActive } from './read-if-active'
import { headersFor } from './use-archive'

export const LocalPhotos = createContext(new Map<string, File>())
type PhotoProps = { owner: QueryOwner; file: CoinImage }
export function Cover(props: PhotoProps) {
  const marker = useRef<HTMLSpanElement>(null)
  const [visible, show] = useState(false)
  useEffect(() => {
    const node = marker.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          show(true)
        }
      },
      { rootMargin: '180px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <span ref={marker} className="aspect-square w-full">
      {visible ? <Photo {...props} small /> : <Skeleton className="size-full" />}
    </span>
  )
}
type Slide = { width: number; height: number; offset: number; zoomed: boolean }
export function Photo({
  owner,
  file,
  slide,
  small,
  captioned,
}: {
  owner: QueryOwner
  file: CoinImage
  small?: boolean
  captioned?: boolean
  slide?: Slide
}) {
  const t = useTranslations('coins')
  const local = useContext(LocalPhotos)
  const variant = slide?.zoomed && slide.offset === 0 ? 'original' : small ? 'small' : 'medium'
  const path = '/numismatics/photos/' + file.id
  const status = useQuery({
    queryKey: [...personalKey(owner), 'coin-preview', file.id],
    enabled: !file.preview && file.state === 'attached',
    queryFn: async ({ signal }) =>
      coinPreviewSchema.parse(
        await readIfActive(signal, () =>
          apiClient.get(path, { signal, headers: headersFor(owner) })
        )
      ),
    refetchInterval: (q) => (q.state.data?.preview || q.state.error ? false : 10000),
    staleTime: Infinity,
    retry: retryRateLimitedRead,
  })
  const ready = file.preview || status.data?.preview

  const { data, error } = useQuery({
    enabled: !!ready || variant === 'original' || (file.state === 'ready' && !local.has(file.id)),
    staleTime: Infinity,
    queryKey: [...personalKey(owner), 'coin-image', file.id, variant],
    queryFn: ({ signal }) =>
      readIfActive(signal, () =>
        apiClient.getBlob(path + '/' + variant, {
          headers: headersFor(owner),
          signal,
        })
      ),
    gcTime: variant === 'small' ? 60_000 : 0,
    retry: retryRateLimitedRead,
  })
  const blob = data ?? local.get(file.id)
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!blob) return
    const src = URL.createObjectURL(blob)
    const image = new window.Image()
    image.onload = () => {
      if (data && variant !== 'original') local.delete(file.id)
      setUrl(src)
    }
    image.src = src
    return () => {
      image.onload = null
      URL.revokeObjectURL(src)
    }
  }, [data, blob, file.id, local, variant])
  const alt = t(file.role ?? 'photo')
  if (error || (status.error && !blob)) return <span role="alert">{t('unavailable')}</span>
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
      alt={captioned ? '' : alt}
      width={256}
      height={256}
      unoptimized
      className="aspect-square w-full rounded-lg bg-muted object-contain"
    />
  )
}
export function Photos({
  files,
  owner,
  album = false,
  compact = false,
  overview = false,
  draft = false,
}: {
  files: CoinImage[]
  owner: QueryOwner
  album?: boolean
  compact?: boolean
  overview?: boolean
  draft?: boolean
}) {
  const [index, setIndex] = useState<number>()
  const t = useTranslations('coins')
  useBack(() => setIndex(undefined), index !== undefined)
  if (!files.length) return null
  return (
    <div
      className={cn(
        'grid gap-2.5 sm:gap-3.5',
        files.length > 1 && 'grid-cols-2',
        compact && files.length === 1 && 'mx-auto max-w-xs'
      )}
    >
      {files.map((file, i) => (
        <button
          type="button"
          aria-label={t('expand', { name: t(file.role ?? 'photo') })}
          className="min-w-0 cursor-zoom-in space-y-2 rounded-xl text-sm text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          key={file.id}
          onClick={() => setIndex(i)}
        >
          <span
            className={cn(
              'relative grid aspect-square overflow-hidden rounded-xl bg-muted [&>img]:absolute [&>img]:inset-0 [&>img]:size-full',
              files.length === 1 && !album && 'md:aspect-[1.45]',
              album && 'max-h-[34dvh] w-full sm:aspect-auto sm:h-[32dvh]',
              compact && 'aspect-[1.65] md:aspect-[2]'
            )}
          >
            <Photo owner={owner} file={file} small={draft} captioned />
            {!album && (
              <span className="absolute right-2 bottom-2 rounded-lg bg-card p-1.5 text-foreground">
                <Expand className="size-4" />
              </span>
            )}
          </span>
          <span
            className={
              album
                ? 'flex items-center justify-between gap-1 text-start'
                : draft
                  ? 'sr-only'
                  : undefined
            }
          >
            {overview ? (
              <Timestamp value={file.createdAt} variant="inline" seconds />
            ) : (
              t(file.role ?? 'photo')
            )}
            {album && <Expand aria-hidden className="size-4 shrink-0" />}
          </span>
        </button>
      ))}
      <Dialog
        open={index !== undefined}
        onOpenChange={(open) => {
          if (!open) setIndex(undefined)
        }}
      >
        <DialogContent
          backdrop={{ forceRender: true, className: 'bg-black/70' }}
          closeLabel={t('close')}
          className="dark h-dvh max-w-none grid-rows-[auto_minmax(0,1fr)_auto] gap-1 rounded-none bg-background px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] text-foreground ring-0 sm:max-w-none sm:px-5 [&_[data-slot=dialog-close]]:size-11"
        >
          <DialogTitle className="flex min-h-11 items-center px-2 pr-12">
            {t(files[index ?? 0]?.role ?? 'photo')}
          </DialogTitle>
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
