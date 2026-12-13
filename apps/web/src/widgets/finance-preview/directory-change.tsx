import { useWatch } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import {
  type AccountChange,
  type AccountDirectory,
  type FinanceAccountGroup,
  financeAccountGroupSchema,
} from '@amcore/shared'

import { getErrorStatus } from '@/shared/api/errors'
import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export type ChangeProps = {
  save: (change: AccountChange['change']) => void
  close: () => void
  busy: boolean
  error: unknown
}

export function ChangeError({ error }: { error: unknown }) {
  const t = useTranslations('financePreview.directory')
  return getErrorStatus(error) === 409 ? (
    <p role="alert" className="text-sm text-danger">
      {t('stale')}
    </p>
  ) : (
    <ApiErrorAlert error={error} />
  )
}

export function GroupEditor({
  data,
  group,
  save,
  close,
  busy,
  error,
}: ChangeProps & { data: AccountDirectory; group: FinanceAccountGroup }) {
  const c = useTranslations('financePreview')
  const form = useLocalizedForm(financeAccountGroupSchema, { defaultValues: group })
  const name = useWatch({ control: form.control, name: 'name' }).trim()
  const duplicate = data.groups.some(
    (item) =>
      item.id !== group.id &&
      item.name.normalize('NFKC').toLowerCase() === name.normalize('NFKC').toLowerCase()
  )
  const disabled = busy || !name || name === group.name || duplicate
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent closeLabel={c('close')}>
        <DialogTitle>{c(group.name ? 'directory.changeGroup' : 'addAccountGroup')}</DialogTitle>
        <form
          onSubmit={form.handleSubmit((values) => {
            if (!disabled) save({ group: values })
          })}
          className="grid gap-4"
        >
          <Label className="grid gap-2">
            {c('accountGroupName')}
            <Input
              className="max-sm:h-11"
              disabled={busy}
              maxLength={80}
              aria-invalid={duplicate}
              {...form.register('name')}
            />
          </Label>
          {duplicate && (
            <span role="alert" className="text-sm text-danger">
              {c('directory.duplicate')}
            </span>
          )}
          <ChangeError error={error} />
          <DialogFooter>
            <Button type="submit" className="max-sm:h-11" disabled={disabled}>
              {c('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
