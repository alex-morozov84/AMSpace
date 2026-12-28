import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinImage } from '@amcore/shared'
import { ImageOff, Plus } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog'
import { Empty, EmptyDescription } from '@/shared/ui/empty'
import { PhotoZoom } from '@/shared/ui/photo-zoom'
import { Timestamp } from '@/shared/ui/timestamp'

import { useBack } from './modal'
import { Photo } from './photo-image'
import {
  capturePhotoOrigin,
  type PhotoOrigin,
  returnPhoto,
  usePhotoTransition,
} from './photo-transition'

export function Photos({
  files,
  owner,
  album = false,
  addSide,
  photoOrigin,
  compact = false,
  overview = false,
  draft = false,
}: {
  files: CoinImage[]
  owner: QueryOwner
  album?: boolean
  addSide?: (side: CoinSide) => void
  photoOrigin?: PhotoOrigin
  compact?: boolean
  overview?: boolean
  draft?: boolean
}) {
  const photoRoot = usePhotoTransition(photoOrigin)
  const [viewerOrigin, setViewerOrigin] = useState<PhotoOrigin>()
  const [index, setIndex] = useState<number>()
  const t = useTranslations('coins')
  const viewer = useRef<HTMLDivElement>(null)
  const stopReturn = useRef<() => void>(undefined)
  useEffect(() => () => stopReturn.current?.(), [])
  const closeViewer = () => {
    const file = index === undefined ? undefined : files[index]
    const image = viewer.current?.querySelector<HTMLImageElement>('.yarl__slide_current img')
    const destination = Array.from(
      photoRoot.current?.querySelectorAll<HTMLImageElement>('[data-coin-frame] img') ?? []
    ).find(
      (candidate) =>
        candidate.closest<HTMLElement>('[data-coin-frame]')?.dataset.coinFrame === file?.id
    )
    const origin = file && capturePhotoOrigin(file.id, image)
    if (origin && destination) stopReturn.current = returnPhoto(origin, destination)
    setIndex(undefined)
  }
  useBack(closeViewer, index !== undefined)
  if (!files.length && !addSide) return null
  const slots = addSide ? albumSlots(files) : files.map((file) => ({ file, side: undefined }))
  const frameClass = cn(
    'relative grid aspect-square overflow-hidden rounded-xl bg-muted [&>img]:absolute [&>img]:inset-0 [&>img]:size-full',
    files.length === 1 && !album && 'md:aspect-[1.45]',
    album && 'max-h-[34dvh] w-full sm:aspect-auto sm:h-[32dvh]',
    compact && 'aspect-[1.65] md:aspect-[2]'
  )
  return (
    <div
      ref={photoRoot}
      className={cn(
        'grid gap-2.5 sm:gap-3.5',
        slots.length > 1 && 'grid-cols-2',
        compact && files.length === 1 && 'mx-auto max-w-xs'
      )}
    >
      {slots.map(({ file, side }) => {
        if (!file && side && addSide)
          return <MissingSide key={side} side={side} add={addSide} frameClass={frameClass} />
        if (!file) return null
        const i = files.indexOf(file)
        return (
          <button
            type="button"
            aria-label={t('expand', { name: t(file.role ?? 'photo') })}
            className="min-w-0 cursor-zoom-in space-y-2 rounded-xl text-sm text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            key={file.id}
            onClick={(event) => {
              stopReturn.current?.()
              setViewerOrigin(capturePhotoOrigin(file.id, event.currentTarget.querySelector('img')))
              setIndex(i)
            }}
          >
            <span data-coin-frame={file.id} className={frameClass}>
              <Photo owner={owner} file={file} small={draft} captioned />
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
            </span>
          </button>
        )
      })}
      <Dialog
        open={index !== undefined}
        onOpenChange={(open) => {
          if (!open) closeViewer()
        }}
      >
        <DialogContent
          ref={viewer}
          backdrop={{ forceRender: true, className: 'bg-black/70' }}
          closeLabel={t('close')}
          className="dark data-open:zoom-in-100 h-dvh max-w-none grid-rows-[auto_minmax(0,1fr)_auto] gap-1 rounded-none bg-background px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] text-foreground ring-0 sm:max-w-none sm:px-5 [&_[data-slot=dialog-close]]:size-11"
        >
          <DialogTitle className="flex min-h-11 items-center px-2 pr-12">
            {t(files[index ?? 0]?.role ?? 'photo')}
          </DialogTitle>
          {index !== undefined && (
            <ViewerZoom
              origin={viewerOrigin}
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

function ViewerZoom({
  origin,
  ...props
}: React.ComponentProps<typeof PhotoZoom> & { origin?: PhotoOrigin }) {
  const stage = usePhotoTransition(origin, true)
  return <PhotoZoom {...props} stageRef={stage} />
}

type CoinSide = 'front' | 'back'
function albumSlots(files: CoinImage[]): Array<{ side?: CoinSide; file?: CoinImage }> {
  const sides: CoinSide[] = ['front', 'back']
  const slots = sides.map((side) => ({ side, file: files.find((file) => file.role === side) }))
  return [
    ...slots,
    ...files.filter((file) => !slots.some((slot) => slot.file === file)).map((file) => ({ file })),
  ]
}

function MissingSide({
  side,
  add,
  frameClass,
}: {
  side: CoinSide
  add: (side: CoinSide) => void
  frameClass: string
}) {
  const t = useTranslations('coins')
  return (
    <div className="min-w-0 space-y-2">
      <Empty className={cn(frameClass, 'flex justify-center gap-1 border p-1.5 sm:gap-3 sm:p-3')}>
        <ImageOff className="hidden size-6 text-muted-foreground sm:block" aria-hidden />
        <EmptyDescription>{t('noSidePhoto')}</EmptyDescription>
        <Button
          variant="outline"
          aria-label={t(side === 'front' ? 'addFront' : 'addBack')}
          onClick={() => add(side)}
        >
          <Plus />
          {t('addSidePhoto')}
        </Button>
      </Empty>
      <p className="text-sm text-muted-foreground">{t(side)}</p>
    </div>
  )
}
