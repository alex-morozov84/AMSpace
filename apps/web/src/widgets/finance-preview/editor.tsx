import { useId, useRef, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { useLocale, useTranslations } from 'next-intl'
import { PaperclipIcon, UploadCloudIcon, XIcon } from 'lucide-react'
import { z } from 'zod'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Disclosure } from '@/shared/ui/disclosure'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { ChoicePicker, FieldSelect } from './controls'
import { DateField } from './date-fields'
import {
  type Account,
  type Attachment,
  type Choice,
  currentMoment,
  type Kind,
  type Operation,
  type Trip,
  tripLabel,
} from './model'

const schema = z.object({
  amount: z
    .string()
    .regex(/^\d+([.,]\d{1,2})?$/)
    .refine((value) => {
      const cents = Math.round(Number(value.replace(',', '.')) * 100)
      return Number.isSafeInteger(cents) && cents > 0
    }),
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
  description: z.string(),
  note: z.string(),
})
type FavoriteGroup = Kind | 'merchant'
export type Catalogs = Record<FavoriteGroup, string[]>
export type EditorState = { kind: Kind; operation?: Operation; trip?: string }

export function OperationEditor({
  state,
  accounts,
  trips,
  catalogs,
  favorites,
  toggleFavorite,
  close,
  save,
  remove,
}: {
  state: EditorState
  accounts: Account[]
  trips: Trip[]
  catalogs: Catalogs
  favorites: Catalogs
  toggleFavorite: (group: FavoriteGroup, value: string) => void
  close: () => void
  save: (operation: Operation) => void
  remove: (id: string) => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const id = useId()
  const amountInput = useRef<HTMLInputElement>(null)
  const { operation, kind } = state
  const [at] = useState(() => operation?.at ?? currentMoment())
  const [category, setCategory] = useState<Choice | undefined>(operation?.category)
  const [merchant, setMerchant] = useState<Choice | undefined>(operation?.merchant)
  const [files, setFiles] = useState(operation?.files ?? [])
  const [account, setAccount] = useState(operation?.account ?? '')
  const [trip, setTrip] = useState(operation?.trip ?? state.trip ?? '')
  const [confirm, setConfirm] = useState(false)
  const [pendingFile, setPendingFile] = useState<Attachment>()
  const form = useLocalizedForm(schema, {
    defaultValues: {
      amount: operation ? String(operation.amount / 100) : '',
      date: at.slice(0, 10),
      time: at.slice(11),
      description: operation?.description ?? '',
      note: operation?.note ?? '',
    },
  })
  const date = useWatch({ control: form.control, name: 'date' })
  const selectedTrip = trips.find((item) => item.id === trip)
  const amount = form.register('amount')
  function attach(list: FileList | null) {
    if (!list) return
    const additions: Attachment[] = Array.from(list, (file) => ({
      name: file.name,
      url: URL.createObjectURL(file),
    }))
    setFiles((current) => [...current, ...additions])
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        closeLabel={t('close')}
        initialFocus={amountInput}
        className="flex max-h-[calc(100dvh-1rem)] flex-col sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t(kind)}</DialogTitle>
          <DialogDescription>{t('demo')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col gap-4"
          onSubmit={form.handleSubmit((values) => {
            save({
              id: operation?.id ?? crypto.randomUUID(),
              kind,
              at: values.date + 'T' + values.time,
              amount: Math.round(Number(values.amount.replace(',', '.')) * 100),
              category,
              merchant,
              description: values.description.trim(),
              note: values.note.trim(),
              account,
              trip,
              files,
            })
          })}
        >
          <div className="min-h-0 space-y-4 overflow-y-auto p-1">
            <div className="space-y-1.5">
              <Label htmlFor={id + '-amount'}>{t('amount')}</Label>
              <Input
                {...amount}
                id={id + '-amount'}
                inputMode="decimal"
                ref={(node) => {
                  amount.ref(node)
                  amountInput.current = node
                }}
                aria-invalid={Boolean(form.formState.errors.amount)}
                onChange={(event) => {
                  const value = event.currentTarget.value.replace(/[^\d.,]/g, '')
                  event.currentTarget.value = value.match(/^\d*(?:[.,]\d{0,2})?/)?.[0] ?? ''
                  if (/^[.,]/.test(event.currentTarget.value))
                    event.currentTarget.value = '0' + event.currentTarget.value
                  void amount.onChange(event)
                }}
              />
              {form.formState.errors.amount && (
                <p role="alert" className="text-danger">
                  {t('invalidAmount')}
                </p>
              )}
            </div>
            <ChoicePicker
              label={t(kind === 'income' ? 'project' : 'category')}
              items={catalogs[kind]}
              choice={category}
              favorites={favorites[kind]}
              toggleFavorite={(value) => toggleFavorite(kind, value)}
              change={setCategory}
              optional
            />
            {kind === 'expense' ? (
              <ChoicePicker
                label={t('shop')}
                items={catalogs.merchant}
                choice={merchant}
                favorites={favorites.merchant}
                toggleFavorite={(value) => toggleFavorite('merchant', value)}
                change={setMerchant}
                optional
              />
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor={id + '-description'}>{t('description')}</Label>
                <Input id={id + '-description'} {...form.register('description')} />
              </div>
            )}
            {selectedTrip && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2">
                <span className="text-sm">{tripLabel(selectedTrip, locale)}</span>
                <Button type="button" variant="outline" onClick={() => setTrip('')}>
                  {t('noTrip')}
                </Button>
              </div>
            )}
            <Disclosure label={t('details')} contentClassName="grid gap-3">
              <div className="grid grid-cols-2 gap-2">
                <DateField
                  label={t('date')}
                  value={date}
                  change={(value) => form.setValue('date', value)}
                />
                <Label className="grid gap-1.5">
                  {t('time')}
                  <Input type="time" required {...form.register('time')} />
                </Label>
              </div>
              <FieldSelect
                label={t('account')}
                items={[
                  { value: '', label: t('noAccount') },
                  ...accounts
                    .filter((item) => !item.archived || item.id === account)
                    .map((item) => ({
                      value: item.id,
                      label: item.archived ? item.name + ' / ' + t('archived') : item.name,
                    })),
                ]}
                value={account}
                change={setAccount}
              />
              {kind === 'expense' && (
                <FieldSelect
                  label={t('trip')}
                  items={[
                    { value: '', label: t('noTrip') },
                    ...trips.map((item) => ({ value: item.id, label: tripLabel(item, locale) })),
                  ]}
                  value={trip}
                  change={setTrip}
                />
              )}
              <Label className="grid gap-1.5">
                {t('note')}
                <Input {...form.register('note')} />
              </Label>
            </Disclosure>
            <div className="relative grid justify-items-center gap-1 rounded-lg border border-dashed border-line-strong bg-muted/40 px-4 py-4 text-center shadow-xs hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
              <UploadCloudIcon aria-hidden="true" className="size-5 text-muted-foreground" />
              <Label htmlFor={id + '-files'}>{t('chooseFiles')}</Label>
              <p id={id + '-file-hint'} className="text-xs text-muted-foreground">
                {t('fileHint')}
              </p>
              <Input
                id={id + '-files'}
                aria-describedby={id + '-file-hint'}
                className="absolute inset-0 h-full cursor-pointer opacity-0"
                type="file"
                multiple
                accept="image/*,application/pdf"
                onChange={(event) => {
                  attach(event.currentTarget.files)
                  event.currentTarget.value = ''
                }}
              />
            </div>
            <ul className="space-y-1">
              {files.map((file) => (
                <li
                  key={file.url}
                  className="flex items-center gap-2 rounded-md border border-line-soft bg-muted/40 px-3 py-1.5"
                >
                  <PaperclipIcon aria-hidden="true" className="size-4 shrink-0" />
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 break-all underline"
                  >
                    {file.name}
                  </a>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('removeFile', { name: file.name })}
                    onClick={() => setPendingFile(file)}
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter className="shrink-0">
            {operation && (
              <Button type="button" variant="outline" onClick={() => setConfirm(true)}>
                {t('deleteOperation')}
              </Button>
            )}
            <Button type="submit" className="finance-preview-action max-sm:h-12">
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
        {pendingFile && (
          <ConfirmDialog
            open
            onOpenChange={(open) => {
              if (!open) setPendingFile(undefined)
            }}
            title={t('removeFile', { name: pendingFile.name })}
            description={t('removeFileHint')}
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            variant="destructive"
            onConfirm={() => {
              setFiles((current) => current.filter((file) => file.url !== pendingFile.url))
              setPendingFile(undefined)
            }}
          />
        )}
        {operation && (
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={t('deleteTitle')}
            description={t('deleteText')}
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            variant="destructive"
            onConfirm={() => remove(operation.id)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
