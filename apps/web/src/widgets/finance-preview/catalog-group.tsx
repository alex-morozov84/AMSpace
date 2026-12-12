import { Children, type ReactNode, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDownIcon, PencilIcon, PlusIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

export function CatalogGroup({
  name,
  add,
  edit,
  children,
}: {
  name: string
  add?: () => void
  edit?: () => void
  children: ReactNode
}) {
  const t = useTranslations('financePreview.catalogPrototype')
  const [expanded, setExpanded] = useState(true)
  const hasEntries = Children.count(children) > 0
  return (
    <Card className="gap-0 overflow-hidden rounded-xl py-0">
      <div className="flex items-center bg-muted pe-2">
        <h3 className="min-w-0 flex-1">
          {hasEntries ? (
            <Button
              variant="ghost"
              className="h-auto min-h-12 w-full justify-start gap-2 rounded-none px-4 py-2 text-start font-semibold whitespace-normal hover:bg-foreground/5"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <ChevronDownIcon
                aria-hidden="true"
                className={cn(
                  'transition-transform duration-200 ease-out motion-reduce:transition-none',
                  !expanded && '-rotate-90'
                )}
              />
              <span className="min-w-0 wrap-anywhere">{name}</span>
            </Button>
          ) : (
            <span className="block px-4 py-3 text-sm font-semibold wrap-anywhere">{name}</span>
          )}
        </h3>
        {edit && (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={t('editGroup', { name })}
            title={t('editGroup', { name })}
            className="max-md:size-11"
            onClick={edit}
          >
            <PencilIcon aria-hidden="true" />
          </Button>
        )}
        {add && (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={t('addToGroup', { name })}
            title={t('addToGroup', { name })}
            className="max-md:size-11"
            onClick={add}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <div
        aria-hidden={!expanded}
        inert={!expanded}
        className={cn(
          'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
          expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <ul className="divide-y border-t empty:hidden">{children}</ul>
        </div>
      </div>
    </Card>
  )
}
