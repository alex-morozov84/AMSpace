import { useEffect, useEffectEvent } from 'react'

import 'client-only'

type CloseWatcher = EventTarget & { destroy: () => void }

export function useCloseRequest(layer: string | false, close: () => void) {
  const closeRequest = useEffectEvent(close)
  useEffect(() => {
    const { CloseWatcher } = window as Window & { CloseWatcher?: new () => CloseWatcher }
    if (!layer || !CloseWatcher) return
    const watcher = new CloseWatcher()
    watcher.addEventListener('close', () => closeRequest())
    return () => watcher.destroy()
  }, [layer])
}
