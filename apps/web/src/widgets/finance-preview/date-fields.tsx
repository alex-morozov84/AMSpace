import { type ReactNode, useId, useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useLocale, useTranslations } from 'next-intl'
import { coerceSupportedLocale } from '@amcore/shared'
import { CalendarDays } from 'lucide-react'

import { calendarLocales } from '@/shared/lib/calendar-locales'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Calendar } from '@/shared/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import { numericDate } from './model'

const toDate = (value: string) => new Date(value + 'T00:00Z')
const toText = (value: Date) => value.toISOString().slice(0, 10)

function CalendarField({
  label,
  text,
  open,
  setOpen,
  children,
  compact,
  triggerClassName,
}: {
  label: string
  text: string
  open: boolean
  setOpen: (open: boolean) => void
  children: ReactNode
  compact?: boolean
  triggerClassName?: string
}) {
  const id = useId()
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <span id={id} className={compact ? 'sr-only' : 'text-sm leading-none font-medium'}>
        {label}
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className={cn(
                compact
                  ? 'h-11 w-full justify-between gap-2 sm:h-9'
                  : 'h-9 w-full justify-between gap-2',
                triggerClassName
              )}
            />
          }
          aria-labelledby={id + ' ' + id + '-value'}
        >
          <span id={id + '-value'} className="truncate">
            {text}
          </span>
          <CalendarDays aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] p-0">
          {children}
        </PopoverContent>
      </Popover>
    </div>
  )
}

export function DateField({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (value: string) => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const selected = value ? toDate(value) : undefined
  return (
    <CalendarField
      label={label}
      text={value ? numericDate(value, locale) : t('chooseDate')}
      open={open}
      setOpen={setOpen}
    >
      <Calendar
        mode="single"
        required
        timeZone="UTC"
        captionLayout="dropdown"
        locale={calendarLocales[coerceSupportedLocale(locale)]}
        selected={selected}
        defaultMonth={selected}
        onSelect={(date) => {
          change(toText(date))
          setOpen(false)
        }}
      />
    </CalendarField>
  )
}

export type DateInterval = { from?: string; to?: string }

export function RangeField({
  value,
  apply,
  compact,
  triggerClassName,
}: {
  compact?: boolean
  triggerClassName?: string
  value?: DateInterval
  apply: (interval: DateInterval) => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange>()
  const selected =
    draft ??
    (value?.from && value.to ? { from: toDate(value.from), to: toDate(value.to) } : undefined)
  const text =
    value?.from && value.to
      ? t('chosenDates', {
          from: numericDate(value.from, locale),
          to: numericDate(value.to, locale),
        })
      : t('chooseDates')
  return (
    <div className="max-w-sm">
      <CalendarField
        label={t('range')}
        compact={compact}
        triggerClassName={triggerClassName}
        text={text}
        open={open}
        setOpen={(next) => {
          setOpen(next)
          setDraft(undefined)
        }}
      >
        <Calendar
          mode="range"
          required
          min={0}
          resetOnSelect
          timeZone="UTC"
          captionLayout="dropdown"
          locale={calendarLocales[coerceSupportedLocale(locale)]}
          selected={selected}
          defaultMonth={selected?.from}
          onSelect={(range) => {
            if (!range.from || !range.to) {
              setDraft(range)
              return
            }
            apply({ from: toText(range.from), to: toText(range.to) })
            setDraft(undefined)
            setOpen(false)
          }}
        />
        <p role="status" className="min-h-7 px-3 pb-2 text-xs text-muted-foreground">
          {draft?.from && !draft.to ? t('chooseEndDate') : t('chooseStartDate')}
        </p>
      </CalendarField>
    </div>
  )
}
