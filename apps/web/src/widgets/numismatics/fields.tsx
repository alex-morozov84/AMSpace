import type { UseFormReturn } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import type { CoinFields } from '@amcore/shared'

import { Disclosure } from '@/shared/ui/disclosure'
import { Input } from '@/shared/ui/input'

export const blank: CoinFields = {
  title: '',
  country: '',
  year: '',
  denomination: '',
  condition: '',
  source: '',
  contributor: '',
  metal: '',
  weight: '',
  diameter: '',
  edgeType: '',
  mint: '',
  description: '',
  note: '',
}
export function Fields({
  form,
  note = false,
}: {
  form: UseFormReturn<CoinFields>
  note?: boolean
}) {
  const t = useTranslations('coins')
  const keys: Array<keyof CoinFields> = note
    ? ['note']
    : ['title', 'denomination', 'country', 'year', 'note']
  return (
    <div className="grid gap-3">
      <Inputs form={form} keys={keys} />
      {!note && (
        <>
          <Disclosure
            animated
            label={t('specifications')}
            className="border-t pt-2 [&>summary]:min-h-11"
          >
            <Inputs
              form={form}
              keys={['metal', 'mint', 'weight', 'diameter', 'edgeType', 'condition', 'description']}
            />
          </Disclosure>
          <Disclosure animated label={t('source')} className="border-t pt-2 [&>summary]:min-h-11">
            <Inputs form={form} keys={['contributor', 'source']} />
          </Disclosure>
        </>
      )}
    </div>
  )
}
function Inputs({
  form,
  keys,
}: {
  form: UseFormReturn<CoinFields>
  keys: Array<keyof CoinFields>
}) {
  const t = useTranslations('coins')
  return (
    <div className="grid grid-cols-2 items-end gap-3">
      {keys.map((k) => (
        <label
          key={k}
          className={
            k === 'note' || k === 'description'
              ? 'col-span-full grid gap-1 text-sm font-medium'
              : 'grid min-w-0 gap-1 text-sm font-medium'
          }
        >
          <span className={keys.length === 1 ? 'sr-only' : undefined}>{t(k)}</span>
          {k === 'note' || k === 'description' ? (
            <textarea
              {...form.register(k)}
              maxLength={k === 'description' ? 2500 : 5000}
              className="min-h-24 w-full rounded-lg border border-input bg-background p-3 text-base font-normal focus-visible:ring-2 focus-visible:ring-ring"
            />
          ) : (
            <Input
              {...form.register(k)}
              inputMode={k === 'weight' || k === 'diameter' ? 'decimal' : undefined}
              maxLength={120}
              className="h-11 bg-background text-base font-normal"
            />
          )}
          {form.formState.errors[k] && (
            <span role="alert">{form.formState.errors[k]?.message}</span>
          )}
        </label>
      ))}
    </div>
  )
}
export const actions =
  'sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t bg-popover py-3 [&_button]:h-11'
