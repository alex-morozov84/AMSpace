import { useTranslations } from 'next-intl'
import type { FinanceTag } from '@amcore/shared'
import { HashIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'

export function OperationTagBadges({
  tags,
  filterTag,
}: {
  tags: FinanceTag[]
  filterTag?: (id: string) => void
}) {
  const t = useTranslations('financePreview.tags')
  return (
    <div className="flex min-w-0 flex-wrap gap-1.5">
      {tags.map(({ id, name }) => {
        const label = (
          <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary max-md:px-2 max-md:py-0.5">
            <HashIcon aria-hidden="true" className="size-3 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{name}</span>
          </span>
        )
        return filterTag ? (
          <Button
            key={id}
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto min-h-7 max-w-full rounded-full max-md:min-h-9 p-0 text-start whitespace-normal"
            aria-label={t('filterBy', { name })}
            onClick={() => filterTag(id)}
          >
            {label}
          </Button>
        ) : (
          <span key={id} className="max-w-full">
            {label}
          </span>
        )
      })}
    </div>
  )
}
