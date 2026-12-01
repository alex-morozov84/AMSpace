import { useId, useState } from 'react'
import { useFormState, useWatch } from 'react-hook-form'
import { useLocale, useTranslations } from 'next-intl'
import { z } from 'zod'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { toast } from '@/shared/ui/toast'

import { DateField } from './date-fields'
import { moscowInstant } from './journal-api'
import { type Account, currentMoment, money, type Point } from './model'

const pointSchema = z.object({
  at: z.iso.datetime({ local: true, precision: -1 }),
  note: z.string().trim(),
})
const accountSchema = z.object({ name: z.string().trim().min(1).max(80) })
function amount(value: string) {
  return /^-?\d+([.,]\d{1,2})?$/.test(value)
    ? Math.round(Number(value.replace(',', '.')) * 100)
    : NaN
}

export function SnapshotEditor({
  point,
  initialAt,
  points,
  accounts,
  close,
  save,
}: {
  point?: Point
  initialAt?: string
  points: Point[]
  accounts: Account[]
  close: () => void
  save: (point: Point) => void | Promise<void>
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      point
        ? Object.entries(point.balances).map(([key, value]) => [key, String(value / 100)])
        : accounts.filter((account) => !account.archived).map((account) => [account.id, ''])
    )
  )
  const [error, setError] = useState<'invalidBalance' | 'duplicatePoint'>()
  const [apiError, setApiError] = useState<unknown>()
  const form = useLocalizedForm(pointSchema, {
    defaultValues: { at: point?.at ?? initialAt ?? currentMoment(), note: point?.note ?? '' },
  })
  const { isSubmitting } = useFormState({ control: form.control })
  const at = useWatch({ control: form.control, name: 'at' })
  const previousBalances = points.reduce<Point | undefined>((previous, item) => {
    if (item.id === point?.id || item.at >= at) return previous
    return !previous || item.at > previous.at ? item : previous
  }, undefined)?.balances
  const balances = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, amount(value)])
  )
  const amounts = Object.values(balances)
  const complete = amounts.length > 0 && amounts.every(Number.isSafeInteger)
  function toggle(id: string, included: boolean) {
    setValues((previous) => {
      if (included) return { ...previous, [id]: '' }
      const next = { ...previous }
      delete next[id]
      return next
    })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) close()
      }}
    >
      <DialogContent
        closeLabel={t('close')}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t(point ? 'editSnapshot' : 'newSnapshot')}</DialogTitle>
          <DialogDescription>{t('snapshotHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={form.handleSubmit(async (details) => {
            setApiError(undefined)
            if (!complete) {
              setError('invalidBalance')
              return
            }
            const instant = details.at === point?.at ? point.instant : undefined
            const capturedAt = instant ?? moscowInstant(details.at)
            if (
              points.some(
                (item) =>
                  item.id !== point?.id && (item.instant ?? moscowInstant(item.at)) === capturedAt
              )
            ) {
              setError('duplicatePoint')
              return
            }
            try {
              await save({
                id: point?.id ?? crypto.randomUUID(),
                balances,
                ...details,
                instant,
              })
              toast.add({ type: 'success', title: t('snapshotSaved') })
            } catch (failure) {
              setApiError(failure)
            }
          })}
        >
          <div className="grid grid-cols-2 gap-2">
            <DateField
              label={t('date')}
              value={at.slice(0, 10)}
              change={(date) => form.setValue('at', date + at.slice(10))}
            />
            <Label className="grid gap-1.5">
              {t('time')}
              <Input
                type="time"
                required
                value={at.slice(11)}
                onChange={(event) =>
                  form.setValue('at', at.slice(0, 11) + event.currentTarget.value)
                }
              />
            </Label>
          </div>
          {accounts
            .filter((account) => !account.archived || account.id in (point?.balances ?? {}))
            .map((account) => {
              const previous = previousBalances?.[account.id]
              const entered = balances[account.id]
              const delta =
                previous === undefined || entered === undefined ? NaN : entered - previous
              return (
                <div key={account.id} className="grid grid-cols-2 items-start gap-2">
                  <Label className="min-h-9 gap-2">
                    <Checkbox
                      className="data-checked:border-[var(--finance-accent)] data-checked:bg-[var(--finance-accent)] data-checked:text-[var(--finance-accent-foreground)]"
                      checked={account.id in values}
                      onCheckedChange={(checked) => {
                        toggle(account.id, checked)
                        setError(undefined)
                      }}
                    />
                    {account.name}
                  </Label>
                  <div className="grid gap-1">
                    <Input
                      aria-label={account.name + ' / ' + t('sum')}
                      inputMode="decimal"
                      disabled={!(account.id in values)}
                      value={values[account.id] ?? ''}
                      placeholder={previous === undefined ? undefined : money(previous, locale)}
                      onChange={(event) => {
                        const next = event.target.value
                        setValues((current) => ({ ...current, [account.id]: next }))
                        setError(undefined)
                      }}
                    />
                    {previous !== undefined && (
                      <span className="text-xs text-muted-foreground">
                        {t('previousAmount', { amount: money(previous, locale) })}
                      </span>
                    )}
                    {Number.isSafeInteger(delta) && (
                      <span className="text-xs font-medium tabular-nums">
                        {t('balanceDelta', {
                          amount: (delta > 0 ? '+' : '') + money(delta, locale),
                        })}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          <Label className="grid gap-1.5">
            {t('note')}
            <Input {...form.register('note')} />
          </Label>
          {complete && (
            <p>
              {t('total', {
                amount: money(
                  amounts.reduce((a, b) => a + b, 0),
                  locale
                ),
              })}
            </p>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {t(error)}
            </p>
          )}
          <ApiErrorAlert error={apiError} />
          <DialogFooter>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="finance-preview-action max-sm:h-12"
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AccountsEditor({
  accounts,
  close,
  save,
}: {
  accounts: Account[]
  close: () => void
  save: (account: Account) => void | Promise<void>
}) {
  const t = useTranslations('financePreview')
  const nameErrorId = useId()
  const [editing, setEditing] = useState<Account>()
  const [duplicate, setDuplicate] = useState(false)
  const [apiError, setApiError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const form = useLocalizedForm(accountSchema, { defaultValues: { name: '' } })
  const { errors } = useFormState({ control: form.control })
  async function update(account: Account): Promise<boolean> {
    setBusy(true)
    setApiError(undefined)
    try {
      await save(account)
      toast.add({ type: 'success', title: t('accountSaved') })
      return true
    } catch (failure) {
      setApiError(failure)
      return false
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent
        closeLabel={t('close')}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t('manage')}</DialogTitle>
          <DialogDescription>{t('accountHint')}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {accounts.map((account) => (
            <li
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
            >
              <span>
                {account.name}
                {account.archived && (
                  <small className="block text-muted-foreground">{t('archived')}</small>
                )}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditing(account)
                    form.reset({ name: account.name })
                    setDuplicate(false)
                    form.setFocus('name')
                  }}
                >
                  {t('rename')}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void update({ ...account, archived: !account.archived })}
                >
                  {t(account.archived ? 'restore' : 'archive')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-2"
          onSubmit={form.handleSubmit(async ({ name }) => {
            if (
              accounts.some(
                (account) =>
                  account.id !== editing?.id && account.name.toLowerCase() === name.toLowerCase()
              )
            ) {
              setDuplicate(true)
              return
            }
            if (
              !(await update({
                id: editing?.id ?? crypto.randomUUID(),
                name,
                archived: editing?.archived,
              }))
            )
              return
            setEditing(undefined)
            setDuplicate(false)
            form.reset()
          })}
        >
          <Label className="grid gap-1.5">
            {t('name')}
            <Input
              maxLength={80}
              aria-required="true"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? nameErrorId : undefined}
              {...form.register('name')}
            />
          </Label>
          {errors.name && (
            <p id={nameErrorId} role="alert" className="text-danger">
              {t('requiredName')}
            </p>
          )}
          {duplicate && (
            <p role="alert" className="text-danger">
              {t('duplicateAccount')}
            </p>
          )}
          <ApiErrorAlert error={apiError} />
          <DialogFooter>
            <Button type="submit" disabled={busy} className="finance-preview-action max-sm:h-12">
              {t(editing ? 'save' : 'addAccount')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
