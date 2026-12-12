'use client'

import type { ReactNode } from 'react'
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer'
import { XIcon } from 'lucide-react'

import {
  AndroidBackPopupRoot,
  useAndroidBackPopup,
  useAndroidBackPopupRoot,
} from './android-back-popup'
import { Button } from './button'

function Drawer<Payload>({ actionsRef, ...props }: DrawerPrimitive.Root.Props<Payload>) {
  const layer = useAndroidBackPopupRoot(actionsRef)
  return (
    <AndroidBackPopupRoot value={layer}>
      <DrawerPrimitive.Root<Payload> {...props} actionsRef={layer.actions} />
    </AndroidBackPopupRoot>
  )
}
const DrawerTrigger = DrawerPrimitive.Trigger
const DrawerTitle = DrawerPrimitive.Title

function DrawerContent({ children, closeLabel }: { children: ReactNode; closeLabel: string }) {
  const render = useAndroidBackPopup(undefined, true)
  return (
    <DrawerPrimitive.Portal>
      <DrawerPrimitive.Backdrop
        forceRender
        data-slot="drawer-backdrop"
        className="fixed inset-0 z-50 bg-black/30 transition-opacity supports-backdrop-filter:backdrop-blur-xs data-starting-style:opacity-0 data-ending-style:opacity-0"
      />
      <DrawerPrimitive.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
        <DrawerPrimitive.Popup
          render={render}
          className="relative w-full transform-[translateY(var(--drawer-swipe-movement-y))] rounded-t-xl border border-border bg-popover text-popover-foreground transition-transform duration-200 data-swiping:transition-none data-starting-style:transform-[translateY(100%)] data-ending-style:transform-[translateY(100%)] motion-reduce:transition-none"
        >
          <div
            aria-hidden="true"
            data-slot="drawer-handle"
            className="grid h-6 touch-none place-items-center"
          >
            <div className="h-1 w-10 rounded-full bg-muted-foreground" />
          </div>
          <DrawerPrimitive.Content className="grid max-h-[85dvh] gap-4 overflow-y-auto p-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {children}
          </DrawerPrimitive.Content>
          <DrawerPrimitive.Close
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-2 size-11"
                aria-label={closeLabel}
              />
            }
          >
            <XIcon aria-hidden="true" />
          </DrawerPrimitive.Close>
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPrimitive.Portal>
  )
}

export { Drawer, DrawerContent, DrawerTitle, DrawerTrigger }
