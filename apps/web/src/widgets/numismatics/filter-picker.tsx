import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'

import { Button } from '@/shared/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/shared/ui/combobox'
import { Label } from '@/shared/ui/label'

type Props<T extends string> = {
  title: string
  options: T[]
  values: T[]
  label?: (key: T) => string
  change: (next: T[]) => void
}
export function FilterPicker<T extends string>({
  title,
  options,
  values,
  label = (k) => k,
  change,
}: Props<T>) {
  const t = useTranslations('coins')
  const [open, setOpen] = useState(false)
  const id = useId()
  const all = Array.from(new Set([...values, ...options]))
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{title}</Label>
      <Combobox<T, true>
        multiple
        open={open}
        onOpenChange={setOpen}
        items={all}
        value={values}
        itemToStringLabel={label}
        onValueChange={change}
      >
        <ComboboxTrigger
          id={id}
          aria-label={title}
          className="h-11 w-full min-w-0 aria-expanded:border-selection"
        >
          <span className="truncate">
            {values.length ? values.map(label).join(', ') : t('any')}
          </span>
        </ComboboxTrigger>
        <ComboboxContent
          aria-label={title}
          className="gap-0 overflow-y-auto border-foreground/25 p-0 shadow-xl"
        >
          <div className="shrink-0 border-b bg-muted/50 p-3">
            <ComboboxInput aria-label={t('findOption')} placeholder={t('findOption')} />
          </div>
          <ComboboxEmpty className="text-sm text-muted-foreground not-empty:p-3">
            {t('noOptions')}
          </ComboboxEmpty>
          <ComboboxList className="max-h-56 min-h-0 overflow-y-auto not-empty:p-1.5">
            {(key: T) => (
              <ComboboxItem
                key={key}
                value={key}
                disabled={values.length >= 100 && !values.includes(key)}
                className="my-0.5 min-h-9 rounded-md px-3 pe-8 max-sm:min-h-11 data-selected:bg-selection/15 data-selected:font-medium data-selected:data-highlighted:bg-selection/25"
              >
                <span className="wrap-anywhere">{label(key)}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
          {values.length >= 100 && (
            <p role="status" className="px-3 py-1 text-sm text-muted-foreground">
              {t('selectionLimit')}
            </p>
          )}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t bg-muted/50 p-2">
            <Button variant="ghost" disabled={!values.length} onClick={() => change([])}>
              {t('clearSelection')}
            </Button>
            <Button onClick={() => setOpen(false)}>
              {t('done')} {values.length || ''}
            </Button>
          </div>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
