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
  mintMark: '',
  series: '',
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
    : ['denomination', 'country', 'year', 'mintMark', 'title', 'series']
  return (
    <div className="grid gap-3">
      <Inputs form={form} keys={keys} hideLabels={note} />
      {!note &&
        (
          [
            ['specifications', ['metal', 'mint', 'weight', 'diameter', 'edgeType']],
            ['aboutCoin', ['description']],
            ['collectionDetails', ['condition', 'source', 'note']],
          ] satisfies Array<
            ['specifications' | 'aboutCoin' | 'collectionDetails', Array<keyof CoinFields>]
          >
        ).map(([label, fields]) => (
          <Disclosure
            key={label}
            animated
            label={t(label)}
            className="border-t pt-2 [&>summary]:min-h-11"
          >
            <Inputs form={form} keys={fields} />
          </Disclosure>
        ))}
    </div>
  )
}
function Inputs({
  form,
  keys,
  hideLabels = false,
}: {
  form: UseFormReturn<CoinFields>
  keys: Array<keyof CoinFields>
  hideLabels?: boolean
}) {
  const t = useTranslations('coins')
  return (
    <div className="grid grid-cols-2 items-end gap-3">
      {keys.map((k) => (
        <label
          key={k}
          className={
            ['note', 'description', 'title', 'series'].includes(k)
              ? 'col-span-full grid gap-1 text-sm font-medium'
              : 'grid min-w-0 gap-1 text-sm font-medium'
          }
        >
          <span className={hideLabels ? 'sr-only' : undefined}>{t(k)}</span>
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
