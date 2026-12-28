import { useLayoutEffect, useRef } from 'react'

import styles from './photo-transition.module.css'

export type PhotoOrigin = {
  id: string
  src: string
  ratio: number
  bounds: DOMRect
}

function fit(frame: DOMRect, ratio: number) {
  const width = Math.min(frame.width, frame.height * ratio)
  const height = width / ratio
  return {
    x: frame.x + (frame.width - width) / 2,
    y: frame.y + (frame.height - height) / 2,
    width,
    height,
  }
}

export function readPhotoOrigin(
  tile: HTMLElement,
  preferAlternate = true
): PhotoOrigin | undefined {
  const images = tile.querySelectorAll<HTMLImageElement>(
    ':scope[data-coin-cover] img, [data-coin-cover] img'
  )
  const candidates = Array.from(images)
  if (preferAlternate) candidates.reverse()
  const image = candidates.find(
    (img) => img.naturalWidth && getComputedStyle(img).visibility === 'visible'
  )
  const id = image?.closest<HTMLElement>('[data-coin-cover]')?.dataset.coinCover
  if (id) return capturePhotoOrigin(id, image)
}

export function capturePhotoOrigin(
  id: string,
  image?: HTMLImageElement | null
): PhotoOrigin | undefined {
  if (!image?.naturalWidth) return
  return {
    id,
    src: image.currentSrc,
    ratio: image.naturalWidth / image.naturalHeight,
    bounds: image.getBoundingClientRect(),
  }
}

function whenPhotoReady(
  target: HTMLElement,
  viewer: boolean,
  ready: (image?: HTMLImageElement) => void
) {
  const selector = viewer ? '.yarl__slide_current' : null
  let pending: HTMLImageElement | undefined
  let stopped = false
  const stop = () => {
    stopped = true
    observer.disconnect()
  }
  const check = () => {
    if (stopped) return
    const frame = selector ? target.querySelector(selector) : target
    if (frame?.querySelector('[role="alert"]')) {
      stop()
      ready()
      return
    }
    const image = frame?.querySelector('img')
    if (!image || image === pending) return
    pending = image
    void image.decode().then(
      () => finish(image),
      () => finish()
    )
    function finish(decoded?: HTMLImageElement) {
      if (stopped || pending !== image || !image?.isConnected) return
      stop()
      ready(decoded)
    }
  }
  const observer = new MutationObserver(check)
  observer.observe(target, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'class'],
  })
  queueMicrotask(check)
  return stop
}

export function usePhotoTransition(origin?: PhotoOrigin, wholeFrame = false) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!origin || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const target = wholeFrame
      ? root.current
      : Array.from(root.current?.querySelectorAll<HTMLElement>('[data-coin-frame]') ?? []).find(
          (frame) => frame.dataset.coinFrame === origin.id
        )
    if (!target) return
    const from = fit(origin.bounds, origin.ratio)
    const to = fit(target.getBoundingClientRect(), origin.ratio)
    if (!from.width || !to.width) return
    const clone = makeSnapshot(origin.src)
    target.classList.add(styles.destination)
    const flyTo = (destination: typeof from) => fly(clone, from, destination)
    let animation = flyTo(wholeFrame ? from : to)
    if (wholeFrame) animation.pause()
    let disposed = false
    const cleanup = () => {
      if (disposed) return
      disposed = true
      stopWaiting()
      window.removeEventListener('resize', cleanup)
      clone.remove()
      animation.cancel()
      target.classList.remove(styles.destination)
    }
    window.addEventListener('resize', cleanup, { once: true })
    const stopWaiting = whenPhotoReady(target, wholeFrame, (image) => {
      if (!wholeFrame) {
        void animation.finished.then(cleanup, cleanup)
        return
      }
      if (!image) {
        cleanup()
        return
      }
      // The lightbox applies the decoded image's intrinsic size during its load update.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (disposed) return
          const destination = fit(image.getBoundingClientRect(), origin.ratio)
          if (!destination.width) {
            cleanup()
            return
          }
          animation.cancel()
          animation = flyTo(destination)
          void animation.finished.then(cleanup, cleanup)
        })
      )
    })
    return cleanup
  }, [origin, wholeFrame])
  return root
}

type PhotoRect = ReturnType<typeof fit>

function makeSnapshot(src: string) {
  const snapshot = new window.Image()
  snapshot.className = styles.movingPhoto
  snapshot.alt = ''
  snapshot.setAttribute('aria-hidden', 'true')
  snapshot.src = src
  document.body.append(snapshot)
  return snapshot
}

function fly(snapshot: HTMLImageElement, from: PhotoRect, to: PhotoRect) {
  const frame = (rect: PhotoRect) => ({
    transform: `translate(${rect.x}px, ${rect.y}px)`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  })
  return snapshot.animate([frame(from), frame(to)], {
    duration: 300,
    easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)',
    fill: 'both',
  })
}

export function returnPhoto(origin: PhotoOrigin, destination: HTMLImageElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = fit(origin.bounds, origin.ratio)
  const to = fit(destination.getBoundingClientRect(), origin.ratio)
  const fits = ({ x, y, width, height }: PhotoRect) =>
    width > 0 &&
    height > 0 &&
    x >= 0 &&
    y >= 0 &&
    x + width <= innerWidth &&
    y + height <= innerHeight
  if (!fits(from) || !fits(to)) return
  const snapshot = makeSnapshot(destination.currentSrc)
  const animation = fly(snapshot, from, to)
  destination.classList.add(styles.destination)
  const cleanup = () => {
    snapshot.remove()
    destination.classList.remove(styles.destination)
    window.removeEventListener('resize', cleanup)
  }
  window.addEventListener('resize', cleanup, { once: true })
  void animation.finished.then(cleanup, cleanup)
  return cleanup
}
