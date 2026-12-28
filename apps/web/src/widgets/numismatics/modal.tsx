import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'

import { getErrorStatus } from '@/shared/api/errors'
import { cn } from '@/shared/lib/utils'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog'

// The gallery URL never carries private filters or IDs. One same-URL entry
// lets Back dismiss the innermost open dialog, including on desktop.
const layers: Array<() => void> = []
let removing = false
function mark() {
  if (!layers.length || removing || window.history.state?.coinDialog) return
  window.history.pushState({ coinDialog: true }, '')
}
function onBack() {
  if (removing) {
    removing = false
    if (!layers.length) window.removeEventListener('popstate', onBack)
    mark()
    return
  }
  layers.at(-1)?.()
  mark()
}
export function useBack(close: () => void, active = true) {
  const closeRef = useRef(close)
  useLayoutEffect(() => {
    closeRef.current = close
  })
  useLayoutEffect(() => {
    // Shared Dialog owns Android Back when CloseWatcher is available.
    if (!active || ('CloseWatcher' in window && /Android/i.test(navigator.userAgent))) return
    const handler = () => closeRef.current()
    layers.push(handler)
    window.addEventListener('popstate', onBack)
    mark()
    return () => {
      layers.splice(layers.indexOf(handler), 1)
      queueMicrotask(() => {
        if (layers.length) return
        if (window.history.state?.coinDialog && !removing) {
          removing = true
          window.history.back()
        } else if (!removing) window.removeEventListener('popstate', onBack)
      })
    }
  }, [active])
}
export function Modal({
  close,
  heading,
  children,
  wide = false,
}: {
  close: () => void
  heading: string
  children: ReactNode
  wide?: boolean
}) {
  const t = useTranslations('coins')
  useBack(close)
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent
        backdrop={{ forceRender: true, className: 'bg-black/40' }}
        closeLabel={t('close')}
        className={cn(
          'block max-h-[92dvh] max-w-[96vw] overflow-y-auto overscroll-contain rounded-[20px] p-4 text-base wrap-anywhere sm:max-w-[560px] sm:p-6 [&_[data-slot=dialog-close]]:z-10 [&_[data-slot=dialog-close]]:size-10',
          wide &&
            'h-dvh max-h-dvh max-w-full overflow-hidden rounded-none bg-card p-0 sm:h-auto sm:max-h-[92dvh] sm:max-w-[min(94vw,980px)] sm:rounded-[20px] sm:p-0 [&_[data-slot=dialog-close]]:top-4 [&_[data-slot=dialog-close]]:right-4 sm:[&_[data-slot=dialog-close]]:right-7'
        )}
      >
        <DialogTitle className={wide ? 'sr-only' : 'mb-4 pr-9 text-2xl font-bold tracking-tight'}>
          {heading}
        </DialogTitle>
        {wide ? (
          <div className="max-h-dvh overflow-y-auto overscroll-contain px-4 pb-3 sm:max-h-[92dvh] sm:px-7">
            {children}
          </div>
        ) : (
          children
        )}
      </DialogContent>
    </Dialog>
  )
}
export function Problem({ error }: { error: unknown }) {
  const t = useTranslations('coins')
  if (!error) return null
  return getErrorStatus(error) === 409 ? (
    <p role="alert">{t('conflict')}</p>
  ) : (
    <ApiErrorAlert error={error} />
  )
}
export function Confirmation(props: React.ComponentProps<typeof ConfirmDialog>) {
  useBack(() => props.onOpenChange(false), props.open)
  return <ConfirmDialog backdrop={{ forceRender: true }} {...props} />
}
export function Leave({
  open,
  hide,
  leave,
}: {
  open: boolean
  hide: () => void
  leave: () => void
}) {
  const t = useTranslations('coins')
  return (
    <Confirmation
      open={open}
      onOpenChange={hide}
      title={t('leave')}
      description={t('lost')}
      confirmLabel={t('abandon')}
      cancelLabel={t('cancel')}
      variant="destructive"
      onConfirm={leave}
    />
  )
}
