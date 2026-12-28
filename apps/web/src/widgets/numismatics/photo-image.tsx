import { createContext, useContext, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { type CoinImage, coinPreviewSchema } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'
import { ImageSlide } from 'yet-another-react-lightbox'

import { apiClient } from '@/shared/api'
import { retryRateLimitedRead } from '@/shared/api/query-client'
import { personalKey, type QueryOwner } from '@/shared/api/query-session'
import { Skeleton } from '@/shared/ui/skeleton'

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
    <span
      ref={marker}
      data-coin-cover={props.file.id}
      className="aspect-square w-full overflow-hidden rounded-lg [&>img]:rounded-none [&>img]:bg-transparent"
    >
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
  const decoded = useDecodedPhoto(blob)
  const url = decoded?.url
  useEffect(() => {
    if (data && decoded?.blob === data && variant !== 'original') local.delete(file.id)
  }, [data, decoded, file.id, local, variant])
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

function useDecodedPhoto(blob?: Blob) {
  const [decoded, setDecoded] = useState<{ url: string; blob: Blob }>()
  const active = useRef('')
  useEffect(
    () => () => {
      if (active.current) URL.revokeObjectURL(active.current)
      active.current = ''
    },
    []
  )
  useEffect(() => {
    if (!blob) return
    const next = URL.createObjectURL(blob)
    const image = new window.Image()
    let cancelled = false
    image.src = next
    void image.decode().then(
      () => {
        if (cancelled) return
        active.current = next
        setDecoded({ url: next, blob })
      },
      () => {
        URL.revokeObjectURL(next)
      }
    )
    return () => {
      cancelled = true
      if (active.current !== next) URL.revokeObjectURL(next)
    }
  }, [blob])
  useEffect(() => {
    if (decoded) return () => URL.revokeObjectURL(decoded.url)
  }, [decoded])
  return decoded
}
