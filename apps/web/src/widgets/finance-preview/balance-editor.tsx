import { useId, useState } from 'react'
import { useFormState, useWatch } from 'react-hook-form'
import { useLocale, useTranslations } from 'next-intl'
import { z } from 'zod'

import type { QueryOwner } from '@/shared/api/query-session'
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

import { AccountGroups, pointAccounts } from './account-groups'
import { AccountIcon } from './account-summary'
import { LiveDifference } from './balance-estimate'
import { FieldSelect } from './controls'
import { DateField } from './date-fields'
import { exactMoney } from './exact-money'
import { moscowInstant, moscowMinute } from './journal-api'
import { type Account, type AccountGroup, currentMoment, money, type Point } from './model'
import { includedTotal, partial } from './reconciliation'

const pointSchema = z.object({
  at: z.iso.datetime({ local: true, precision: -1 }),
  note: z.string().trim(),
})
const accountSchema = z.object({ name: z.string().trim().min(1).max(80) })
function amount(value: string) {
  if (!/^-?\d+([.,]\d{1,2})?$/.test(value)) return NaN
  const [whole, fraction = ''] = value.split(/[.,]/)
  return Number(whole + fraction.padEnd(2, '0'))
}

function inputAmount(value?: number) {
  if (value === undefined) return ''
  const digits = String(Math.abs(value)).padStart(3, '0')
  const cents = digits.slice(-2)
  return (value < 0 ? '-' : '') + digits.slice(0, -2) + (cents === '00' ? '' : '.' + cents)
}

export function SnapshotEditor({
  owner,
  point,
  initialAt,
  points: sourcePoints,
  accounts: sourceAccounts,
  groups: sourceGroups = [],
  close,
  save,
}: {
  owner?: QueryOwner
  point?: Point
  initialAt?: string
  points: Point[]
  accounts: Account[]
  groups?: AccountGroup[]
  close: () => void
  save: (point: Point) => void | Promise<void>
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [{ points, accounts, groups, openedAt }] = useState(() => ({
    points: sourcePoints,
    accounts: sourceAccounts,
    groups: sourceGroups,
    openedAt: owner ? moscowMinute(new Date()) : currentMoment(),
  }))
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [excluded, setExcluded] = useState<Set<string>>(
    () =>
      new Set(
        accounts.filter((a) => (point ? !(a.id in point.balances) : a.archived)).map((a) => a.id)
      )
  )
  const [error, setError] = useState<'invalidBalance' | 'duplicatePoint'>()
  const [apiError, setApiError] = useState<unknown>()
  const form = useLocalizedForm(pointSchema, {
    defaultValues: { at: point?.at ?? initialAt ?? openedAt, note: point?.note ?? '' },
  })
  const { isDirty, isSubmitting } = useFormState({ control: form.control })
  const at = useWatch({ control: form.control, name: 'at' })
  const selectedInstant = at === point?.at ? point?.instant : undefined
  const cutoff = selectedInstant
    ? Date.parse(selectedInstant)
    : pointSchema.shape.at.safeParse(at).success
      ? Date.parse(moscowInstant(at))
      : NaN
  let mostRecent = -Infinity
  let prior: Point | undefined
  for (const item of points) {
    if (item.id === point?.id) continue
    const instant = Date.parse(item.instant ?? moscowInstant(item.at))
    if (instant > mostRecent && instant < cutoff) {
      mostRecent = instant
      prior = item
    }
  }
  const previousBalances = prior?.balances
  const defaults = point ? point.balances : previousBalances
  const values = Object.fromEntries(
    accounts.map(({ id }) => [id, draft[id] ?? inputAmount(defaults?.[id])])
  )
  const balances = Object.fromEntries(
    Object.entries(values)
      .filter(([id]) => !excluded.has(id))
      .map(([key, value]) => [key, amount(value)])
  )
  const amounts = Object.values(balances)
  const entered = amounts.filter(Number.isSafeInteger)
  const complete = amounts.length > 0 && amounts.every(Number.isSafeInteger)
  const current = includedTotal(accounts, balances)
  const canSave =
    !point ||
    isDirty ||
    amounts.length !== Object.keys(point.balances).length ||
    Object.entries(balances).some(([id, value]) => point.balances[id] !== value)
  function toggle(id: string, included: boolean) {
    setExcluded((previous) => {
      const next = new Set(previous)
      if (included) next.delete(id)
      else next.add(id)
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
        className="flex max-h-[calc(100dvh-1.5rem)] flex-col gap-3 overflow-hidden max-sm:max-w-[calc(100%-1rem)] max-sm:p-3 sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle>{t(point ? 'editSnapshot' : 'newSnapshot')}</DialogTitle>
          <DialogDescription>{t('snapshotHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col gap-3"
          onSubmit={form.handleSubmit(async (details) => {
            if (!canSave) return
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
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            <fieldset disabled={isSubmitting} className="grid min-w-0 gap-4 p-1">
              <div className="grid grid-cols-2 gap-3">
                <DateField
                  label={t('date')}
                  value={at.slice(0, 10)}
                  change={(date) => form.setValue('at', date + at.slice(10), { shouldDirty: true })}
                />
                <Label className="grid gap-1.5">
                  {t('time')}
                  <Input
                    type="time"
                    required
                    value={at.slice(11)}
                    onChange={(event) =>
                      form.setValue('at', at.slice(0, 11) + event.currentTarget.value, {
                        shouldDirty: true,
                      })
                    }
                  />
                </Label>
              </div>
              <AccountGroups
                accounts={pointAccounts(
                  accounts.filter(
                    (account) => !account.archived || account.id in (point?.balances ?? {})
                  ),
                  point,
                  groups
                )}
                groups={groups}
                balances={balances}
                expand
                forceOpen={error === 'invalidBalance'}
                renderAccount={(account) => {
                  const previous = previousBalances?.[account.id]
                  const entered = balances[account.id]
                  const delta =
                    previous === undefined || entered === undefined ? NaN : entered - previous
                  return (
                    <div
                      key={account.id}
                      className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(7rem,37%)] items-center gap-2 px-3 py-2 max-[500px]:grid-cols-1 max-[500px]:gap-1 sm:grid-cols-[minmax(0,1fr)_12rem]"
                    >
                      <Label className="min-h-11 min-w-0 gap-2">
                        <Checkbox
                          className="data-checked:border-[var(--primary)] data-checked:bg-[var(--primary)] data-checked:text-[var(--primary-foreground)]"
                          checked={!excluded.has(account.id)}
                          onCheckedChange={(checked) => {
                            toggle(account.id, checked)
                            setError(undefined)
                          }}
                        />
                        <AccountIcon type={account.accountType} />
                        <span className="min-w-0 wrap-anywhere">
                          {account.name}
                          {account.includeInTotal === false && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {t('reconcile.excluded')}
                            </span>
                          )}
                        </span>
                      </Label>
                      <div className="grid min-w-0 gap-1 text-end">
                        <Input
                          className="h-11 text-end tabular-nums"
                          aria-invalid={
                            error === 'invalidBalance' &&
                            !excluded.has(account.id) &&
                            !Number.isSafeInteger(entered)
                          }
                          aria-label={account.name + ' / ' + t('sum')}
                          aria-describedby={
                            previous === undefined ? undefined : 'previous-' + account.id
                          }
                          inputMode="decimal"
                          disabled={excluded.has(account.id)}
                          value={values[account.id] ?? ''}

                          onChange={(event) => {
                            const next = event.target.value
                            setDraft((current) => ({ ...current, [account.id]: next }))
                            setError(undefined)
                          }}
                        />
                        {previous !== undefined && (
                          <span
                            id={'previous-' + account.id}
                            className="text-xs text-muted-foreground"
                          >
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
                }}
              />
              <Label className="grid gap-1.5">
                {t('note')}
                <Input {...form.register('note')} />
              </Label>
            </fieldset>
          </div>
          {owner && prior?.instant && complete && Number.isFinite(cutoff) && (
            <LiveDifference
              owner={owner}
              prior={prior}
              accounts={accounts}
              through={new Date(cutoff).toISOString()}
              current={current}
            />
          )}
          {owner && partial(accounts, balances) && (
            <p className="text-xs text-muted-foreground">{t('reconcile.partial')}</p>
          )}
          {entered.length > 0 && (
            <p className="shrink-0 text-end font-semibold wrap-anywhere tabular-nums">
              {t(complete ? 'total' : 'balancePartialTotal', {
                amount: exactMoney(current, locale),
              })}
            </p>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {t(error)}
            </p>
          )}
          <ApiErrorAlert error={apiError} />
          <DialogFooter className="flex-row justify-end border-t-0">
            <Button
              type="button"
              disabled={isSubmitting}
              variant="outline"
              className="min-h-11"
              onClick={close}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!complete || !canSave || isSubmitting}
              className="min-h-11"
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
  groups = [],
  close,
  save,
  saveGroup,
}: {
  accounts: Account[]
  groups?: AccountGroup[]
  close: () => void
  save: (account: Account) => void | Promise<void>
  saveGroup?: (group: AccountGroup) => Promise<void>
}) {
  const t = useTranslations('financePreview')
  const nameErrorId = useId()
  const [editing, setEditing] = useState<Account>()
  const [groupId, setGroupId] = useState('')
  const [newGroup, setNewGroup] = useState<AccountGroup>()
  const [duplicate, setDuplicate] = useState(false)
  const [apiError, setApiError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const form = useLocalizedForm(accountSchema, { defaultValues: { name: '' } })
  const { errors } = useFormState({ control: form.control })
  const name = useWatch({ control: form.control, name: 'name' })
  const unchanged = Boolean(
    editing && name.trim() === editing.name && groupId === (editing.groupId ?? '')
  )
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
  async function createGroup(group: AccountGroup) {
    if (!saveGroup || busy || !group.name.trim()) return
    setBusy(true)
    setApiError(undefined)
    try {
      await saveGroup({ ...group, name: group.name.trim() })
      setGroupId(group.id)
      setNewGroup(undefined)
    } catch (failure) {
      setApiError(failure)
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
        <AccountGroups
          accounts={accounts}
          groups={groups}
          expand
          renderAccount={(account) => (
            <div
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
                  className="max-sm:min-h-11"
                  onClick={() => {
                    setEditing(account)
                    setGroupId(account.groupId ?? '')
                    form.reset({ name: account.name })
                    setDuplicate(false)
                    form.setFocus('name')
                  }}
                >
                  {t(saveGroup ? 'editAccount' : 'rename')}
                </Button>
                <Button
                  variant="outline"
                  className="max-sm:min-h-11"
                  disabled={busy}
                  onClick={() => void update({ ...account, archived: !account.archived })}
                >
                  {t(account.archived ? 'restore' : 'archive')}
                </Button>
              </div>
            </div>
          )}
        />
        <form
          className="grid gap-2"
          onSubmit={form.handleSubmit(async ({ name }) => {
            if (unchanged) return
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
                ...(saveGroup ? { groupId: groupId || null } : {}),
              }))
            )
              return
            setEditing(undefined)
            setGroupId('')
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
          {saveGroup && (
            <FieldSelect
              label={t('accountGroup')}
              value={groupId}
              change={setGroupId}
              items={[
                { value: '', label: t('noAccountGroup') },
                ...groups.map(({ id, name }) => ({ value: id, label: name })),
              ]}
            />
          )}
          <ApiErrorAlert error={apiError} />
          <DialogFooter className="border-t-0">
            <Button type="submit" disabled={busy || unchanged} className="max-sm:h-12">
              {t(editing ? 'save' : 'addAccount')}
            </Button>
          </DialogFooter>
        </form>
        {saveGroup &&
          (newGroup ? (
            <form
              className="grid gap-2 border-t pt-3"
              onSubmit={(event) => {
                event.preventDefault()
                void createGroup(newGroup)
              }}
            >
              <Label className="grid gap-1.5">
                {t('accountGroupName')}
                <Input
                  value={newGroup.name}
                  maxLength={80}
                  onChange={(event) => setNewGroup({ ...newGroup, name: event.target.value })}
                />
              </Label>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setNewGroup(undefined)}
                >
                  {t('cancel')}
                </Button>
                <Button type="submit" disabled={busy || !newGroup.name.trim()}>
                  {t('addAccountGroup')}
                </Button>
              </div>
            </form>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="justify-self-start max-sm:min-h-11"
              disabled={busy}
              onClick={() => setNewGroup({ id: crypto.randomUUID(), name: '' })}
            >
              {t('addAccountGroup')}
            </Button>
          ))}
      </DialogContent>
    </Dialog>
  )
}
