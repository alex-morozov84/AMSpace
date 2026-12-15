import { useTranslations } from 'next-intl'
import type { AccountProperty, ManagedAccount } from '@amcore/shared'

import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { FieldSelect } from './controls'

const options = {
  basis: ['daily', 'minimum'],
  payout: ['daily', 'monthly'],
  investmentKind: ['brokerage', 'iis'],
} as const

export function AccountField({
  field,
  value,
  change,
  invalid,
}: {
  field: AccountProperty
  value: string
  change: (value: string) => void
  invalid: boolean
}) {
  const t = useTranslations('financePreview.directory')
  const c = useTranslations('financePreview')
  if (field === 'basis' || field === 'payout' || field === 'investmentKind')
    return (
      <FieldSelect
        label={t(field)}
        value={value}
        items={[
          { value: '', label: c('choose') },
          ...options[field].map((v) => ({
            value: v,
            label: t(v === 'daily' && field === 'basis' ? 'dailyBalance' : v),
          })),
        ]}
        change={change}
      />
    )
  const date = field === 'opened' || field === 'ends'
  const decimal = ['rate', 'principal', 'limit', 'maturity'].includes(field)
  const digits = ['lastFour', 'bic', 'billingDay', 'dueDay', 'grace'].includes(field)
  return (
    <Label className="grid min-w-0 content-start gap-1.5">
      {t(field)}
      <Input
        type={date ? 'date' : 'text'}
        autoComplete="off"
        inputMode={decimal ? 'decimal' : digits ? 'numeric' : undefined}
        maxLength={field === 'lastFour' ? 4 : field === 'bic' ? 9 : field === 'note' ? 500 : 100}
        aria-invalid={invalid}
        value={value}
        onChange={(event) =>
          change(decimal ? event.target.value.replace(',', '.') : event.target.value)
        }
      />
      {invalid && (
        <span role="alert" className="text-sm text-danger">
          {t(field === 'ends' ? 'invalidEnd' : 'invalid')}
        </span>
      )}
    </Label>
  )
}

export function keptFields(details: ManagedAccount['details'], fields: readonly AccountProperty[]) {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = details[field]?.trim()
      return value ? [[field, value]] : []
    })
  ) as ManagedAccount['details']
}
