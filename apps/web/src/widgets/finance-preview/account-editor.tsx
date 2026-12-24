import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import {
  type AccountDirectory,
  accountProperties,
  type AccountProperty,
  accountTypes,
  includesFreeMoney,
  type ManagedAccount,
  managedAccountSchema,
} from '@amcore/shared'
import { z } from 'zod'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog'
import { Disclosure } from '@/shared/ui/disclosure'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { AccountField, keptFields } from './account-fields'
import { ungroupedName } from './account-labels'
import { FieldSelect } from './controls'
import { ChangeError, type ChangeProps } from './directory-change'

// Filter a copy so a failed submission never removes hidden inputs from the draft.
const accountForm = z
  .custom<ManagedAccount>()
  .transform((value) => ({
    ...value,
    details: keptFields(value.details, [...accountProperties[value.accountType], 'note']),
  }))
  .pipe(managedAccountSchema)

export function AccountEditor({
  original,
  initialGroup,
  data,
  save,
  close,
  error,
  busy,
}: ChangeProps & {
  data: AccountDirectory
  original?: ManagedAccount
  initialGroup?: string | null
}) {
  const t = useTranslations('financePreview.directory')
  const c = useTranslations('financePreview')
  const [discard, setDiscard] = useState(false)
  const [expenseChosen, setExpenseChosen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [initial] = useState<ManagedAccount>(
    () =>
      original ?? {
        id: crypto.randomUUID(),
        name: '',
        groupId: initialGroup ?? null,
        accountType: 'other',
        archived: false,
        allowExpense: true,
        allowIncome: true,
        includeInTotal: true,
        freeMoneyOverride: null,
        details: {},
      }
  )
  const form = useLocalizedForm(accountForm, { defaultValues: initial })
  const values = useWatch({ control: form.control }) as ManagedAccount
  const type = values.accountType
  const fields: AccountProperty[] = [...accountProperties[type], 'note']
  const details = keptFields(values.details, fields)
  const lost = Object.keys(values.details).filter(
    (key) =>
      !!values.details[key as AccountProperty]?.trim() && !fields.includes(key as AccountProperty)
  ) as AccountProperty[]
  const duplicate = data.accounts.some(
    (item) =>
      item.id !== initial.id &&
      item.groupId === values.groupId &&
      item.name.normalize('NFKC').toLowerCase() ===
        values.name.trim().normalize('NFKC').toLowerCase()
  )
  const changed =
    values.name.trim() !== initial.name ||
    type !== initial.accountType ||
    values.groupId !== initial.groupId ||
    values.allowExpense !== initial.allowExpense ||
    values.allowIncome !== initial.allowIncome ||
    (values.includeInTotal ?? true) !== (initial.includeInTotal ?? true) ||
    (values.freeMoneyOverride ?? null) !== (initial.freeMoneyOverride ?? null) ||
    fields.some((key) => details[key] !== initial.details[key])
  const { errors } = form.formState
  function submit() {
    if (duplicate || !changed || busy) return
    if (lost.length && !confirm) {
      setConfirm(true)
      return
    }

    void form.handleSubmit(
      (account) => {
        setConfirm(false)
        save({ account })
      },
      () => {
        setExpanded(true)
        setConfirm(false)
      }
    )()
  }
  function leave() {
    if (confirm) setConfirm(false)
    else if (changed || lost.length) setDiscard(true)
    else close()
  }
  return (
    <>
      <Dialog
        open
        onOpenChange={(open, event) => {
          if (!open) {
            event.cancel()
            if (!busy) leave()
          }
        }}
      >
        <DialogContent
          closeLabel={c('close')}
          className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11"
        >
          <DialogTitle className="pe-8">{c(original ? 'editAccount' : 'addAccount')}</DialogTitle>
          <form
            className="flex min-h-0 flex-col gap-3"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <div className="min-h-0 space-y-4 overflow-y-auto p-1">
              <fieldset disabled={busy || confirm} className="grid min-w-0 gap-4">
                <Label className="grid gap-1.5">
                  {c('name')}
                  <Input
                    maxLength={80}
                    aria-required="true"
                    aria-invalid={duplicate || !!errors.name}
                    {...form.register('name')}
                  />
                </Label>
                {duplicate && (
                  <span role="alert" className="text-sm text-danger">
                    {t('duplicate')}
                  </span>
                )}
                <FieldSelect
                  label={t('type')}
                  value={type}
                  items={accountTypes.map((value) => ({ value, label: t(value) }))}
                  change={(next) => {
                    const accountType = accountTypes.find((key) => key === next)
                    if (!accountType) return
                    form.setValue('accountType', accountType)
                    if (!expenseChosen)
                      form.setValue(
                        'allowExpense',
                        accountType === initial.accountType
                          ? initial.allowExpense
                          : initial.allowExpense &&
                              !['deposit', 'investment', 'savings'].includes(accountType)
                      )
                    form.clearErrors()
                  }}
                />
                <FieldSelect
                  label={c('accountGroup')}
                  value={values.groupId ?? ''}
                  items={[
                    { value: '', label: ungroupedName(data, c('noAccountGroup')) },
                    ...data.groups.map((group) => ({ value: group.id, label: group.name })),
                  ]}
                  change={(value) => form.setValue('groupId', value || null)}
                />
                <Disclosure
                  animated
                  open={expanded}
                  onToggle={(event) => setExpanded(event.currentTarget.open)}
                  label={t('details')}
                  contentClassName="grid gap-3"
                >
                  <p className="text-muted-foreground">{t('private')}</p>
                  {fields.map((field) => (
                    <AccountField
                      key={field}
                      field={field}
                      value={values.details[field] ?? ''}
                      invalid={!!errors.details?.[field]}
                      change={(value) =>
                        form.setValue('details', { ...values.details, [field]: value })
                      }
                    />
                  ))}
                </Disclosure>
                <Disclosure animated label={t('settings')} contentClassName="grid gap-3">
                  {(['allowExpense', 'allowIncome', 'includeInTotal'] as const).map((field) => (
                    <Label key={field} className="flex min-h-10 items-center gap-2">
                      <Checkbox
                        checked={values[field] ?? true}
                        onCheckedChange={(value) => {
                          if (field === 'allowExpense') setExpenseChosen(true)
                          form.setValue(field, value, { shouldDirty: true })
                        }}
                      />
                      <span>
                        {t(field)}
                        {field === 'includeInTotal' && (
                          <span className="mt-1 block text-xs font-normal text-muted-foreground">
                            {t('totalHint')}
                          </span>
                        )}
                      </span>
                    </Label>
                  ))}
                  {(data.accounts.length === 0 ||
                    data.accounts.some((account) =>
                      Object.hasOwn(account, 'freeMoneyOverride')
                    )) && (
                    <FieldSelect
                      label={t('freeMoney')}
                      value={
                        values.freeMoneyOverride == null
                          ? 'type'
                          : values.freeMoneyOverride
                            ? 'yes'
                            : 'no'
                      }
                      items={[
                        {
                          value: 'type',
                          label: t('freeMoneyByType', {
                            included: includesFreeMoney({
                              ...values,
                              includeInTotal: true,
                              freeMoneyOverride: null,
                            })
                              ? 'yes'
                              : 'no',
                          }),
                        },
                        { value: 'yes', label: t('freeMoneyInclude') },
                        { value: 'no', label: t('freeMoneyExclude') },
                      ]}
                      change={(value) =>
                        form.setValue(
                          'freeMoneyOverride',
                          value === 'type' ? null : value === 'yes',
                          { shouldDirty: true }
                        )
                      }
                    />
                  )}
                </Disclosure>
              </fieldset>
            </div>
            {confirm && (
              <p role="alert" className="text-sm text-danger">
                {t('warning')} — {lost.map((field) => t(field)).join(', ')}
              </p>
            )}
            <ChangeError error={error} />
            <DialogFooter className="shrink-0">
              <Button type="button" disabled={busy} variant="outline" onClick={leave}>
                {c('cancel')}
              </Button>
              <Button
                type="submit"
                variant={confirm ? 'destructive' : 'default'}
                disabled={busy || !changed || !values.name.trim() || duplicate}
              >
                {confirm ? t('confirm') : c('save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {discard && (
        <ConfirmDialog
          open
          onOpenChange={setDiscard}
          title={c('catalogPrototype.discardTitle')}
          description={c('catalogPrototype.discardHint')}
          confirmLabel={c('catalogPrototype.discard')}
          cancelLabel={c('catalogPrototype.continueEditing')}
          onConfirm={close}
        />
      )}
    </>
  )
}
