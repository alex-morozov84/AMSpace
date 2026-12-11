'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { LibraryBigIcon, ListIcon, MenuIcon } from 'lucide-react'

import { Button, buttonVariants } from '@/shared/ui/button'
import { RouteProgressLink } from '@/shared/ui/route-progress-link'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/shared/ui/sheet'

import { navigateFinancePanel, useFinancePanel } from './use-finance-panel'

export function FinanceHeaderMenu({ fromProfile = false }: { fromProfile?: boolean }) {
  const [open, setOpen] = useState(false)
  const t = useTranslations('financePreview')
  const [panel] = useFinancePanel()
  const itemClass = 'min-h-12 w-full justify-start gap-3 px-3 text-start'

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="outline" size="icon" className="size-11 shrink-0" />}
        aria-label={t('catalogPrototype.openMenu')}
      >
        <MenuIcon aria-hidden="true" />
      </SheetTrigger>
      <SheetContent side="left" closeLabel={t('close')} className="w-[min(20rem,90vw)] gap-3 p-4">
        <SheetTitle className="px-3 py-2 pe-10 text-lg">
          {t('catalogPrototype.financeMenu')}
        </SheetTitle>
        <nav aria-label={t('catalogPrototype.financeMenu')}>
          {(
            [
              ['operations', '/apps/finance', ListIcon, t('operations')],
              [
                'catalogPrototype',
                '/apps/finance?tab=catalogPrototype',
                LibraryBigIcon,
                t('catalogPrototype.title'),
              ],
            ] as const
          ).map(([target, href, Icon, label]) => {
            const item = (
              <>
                <Icon aria-hidden="true" />
                {label}
              </>
            )
            if (fromProfile) {
              return (
                <RouteProgressLink
                  key={target}
                  href={href}
                  className={buttonVariants({ variant: 'ghost', className: itemClass })}
                  onClick={() => setOpen(false)}
                >
                  {item}
                </RouteProgressLink>
              )
            }
            const active = panel === target
            return (
              <Button
                key={target}
                variant={active ? 'selection' : 'ghost'}
                aria-current={active ? 'page' : undefined}
                className={itemClass}
                onClick={() => {
                  navigateFinancePanel(target, true)
                  setOpen(false)
                }}
              >
                {item}
              </Button>
            )
          })}
        </nav>
      </SheetContent>
    </Sheet>
  )
}
