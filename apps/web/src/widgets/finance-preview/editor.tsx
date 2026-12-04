import { useId, useRef, useState } from 'react'
import { useFormState, useWatch } from 'react-hook-form'
import { useLocale, useTranslations } from 'next-intl'
import {
  FINANCE_ATTACHMENT_COUNT_LIMIT,
  FINANCE_ATTACHMENT_LIMIT_REACHED,
  FINANCE_ATTACHMENT_MAX_BYTES,
  FINANCE_ATTACHMENT_MAX_MIB,
  financeCatalogNameKey,
} from '@amcore/shared'
import { UploadCloudIcon } from 'lucide-react'
import { z } from 'zod'

import { getErrorCode } from '@/shared/api/errors'
import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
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
import { toast } from '@/shared/ui/toast'

import { Attachments } from './attachments'
import { type CatalogManagement, CatalogManager } from './catalog-manager'
import { ChoicePicker, FieldSelect, resolveCatalogChoice } from './controls'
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
import { OperationKind } from './operation-kind'
import { ReceiptLinksEditor } from './receipt-links'
import { useCloseRequest } from './use-close-request'

function amountInCents(value: string) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim())
  if (!match) return NaN
  const [, rubles, cents = ''] = match
  return Number(rubles + cents.padEnd(2, '0'))
}

const schema = z.object({
  amount: z.string().refine((value) => {
    const cents = amountInCents(value)
    return Number.isSafeInteger(cents) && cents > 0
  }),
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
  description: z.string(),
  note: z.string(),
})
type FavoriteGroup = Kind | 'merchant'
export type Catalogs = Record<FavoriteGroup, string[]>
export type CategoryPlaces = ReadonlyMap<string, { items: string[]; favorites: string[] }>
export type EditorState = { kind: Kind; operation?: Operation; trip?: string; draftId?: string }

function sameChoice(left?: Choice, right?: Choice) {
  return left?.value === right?.value && left?.mode === right?.mode
}

export function OperationEditor({
  state,
  accounts,
  trips,
  catalogs,
  favorites,
  categoryPlaces,
  management,
  toggleFavorite,
  close,
  save,
  remove,
  createAttachment,
  discardAttachment,
  storedAttachments,
  storedFileCount = 0,
  serverFiles = false,
  uploadedIds,
  initialAt,
  pending = false,
  error,
  localSaveError = false,
}: {
  state: EditorState
  accounts: Account[]
  trips: Trip[]
  catalogs: Catalogs
  favorites: Catalogs
  categoryPlaces?: CategoryPlaces
  management?: CatalogManagement
  toggleFavorite: (group: FavoriteGroup, value: string, category?: string) => void
  close: () => void
  save: (operation: Operation) => void
  remove?: (id: string) => void
  createAttachment?: (file: File) => Attachment
  discardAttachment?: (url: string) => void
  storedAttachments?: React.ReactNode
  storedFileCount?: number
  serverFiles?: boolean
  uploadedIds?: readonly string[]
  initialAt?: string
  pending?: boolean
  error?: unknown
  localSaveError?: boolean
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const id = useId()
  const amountInput = useRef<HTMLInputElement>(null)
  const { operation } = state
  const [manage, setManage] = useState<FavoriteGroup>()
  const [kind, setKind] = useState(state.kind)
  const [at] = useState(() => operation?.at ?? initialAt ?? currentMoment())
  const [categories, setCategories] = useState<Partial<Record<Kind, Choice | undefined>>>({
    [state.kind]: operation?.category,
  })
  const category = categories[kind]
  const resolvedCategory = resolveCatalogChoice(category, catalogs[kind])
  const scope = resolvedCategory?.mode !== 'review' ? resolvedCategory?.value : undefined
  const places = scope ? categoryPlaces?.get(financeCatalogNameKey(scope)) : undefined
  const [merchant, setMerchant] = useState<Choice | undefined>(operation?.merchant)
  const resolvedMerchant = resolveCatalogChoice(merchant, catalogs.merchant)
  const [receiptLinks, setReceiptLinks] = useState(operation?.receiptLinks ?? [])
  const [linkDraft, setLinkDraft] = useState('')
  const [fileIssue, setFileIssue] = useState<'tooManyAttachments' | 'attachmentTooLarge'>()
  const [draftFiles, setFiles] = useState(operation?.files ?? [])
  const files = draftFiles.filter((file) => !file.id || !uploadedIds?.includes(file.id))
  const [account, setAccount] = useState(operation?.account ?? '')
  const [trip, setTrip] = useState(operation?.trip ?? state.trip ?? '')
  const [confirm, setConfirm] = useState(false)
  const [pendingFile, setPendingFile] = useState<Attachment>()
  const closeLayer = confirm ? 'delete' : pendingFile ? 'file' : manage ? 'catalog' : 'editor'
  useCloseRequest(!pending && closeLayer, () => {
    if (confirm) setConfirm(false)
    else if (pendingFile) setPendingFile(undefined)
    else if (manage) setManage(undefined)
    else close()
  })
  const form = useLocalizedForm(schema, {
    defaultValues: {
      amount: operation ? String(operation.amount / 100) : '',
      date: at.slice(0, 10),
      time: at.slice(11),
      description: operation?.description ?? '',
      note: operation?.note ?? '',
    },
  })
  const { errors, isDirty } = useFormState({ control: form.control })
  const canSave =
    !operation ||
    isDirty ||
    kind !== operation.kind ||
    !sameChoice(resolvedCategory, operation.category) ||
    !sameChoice(resolvedMerchant, operation.merchant) ||
    account !== (operation.account ?? '') ||
    trip !== (operation.trip ?? state.trip ?? '') ||
    receiptLinks.length !== (operation.receiptLinks?.length ?? 0) ||
    receiptLinks.some((link, index) => link !== operation.receiptLinks?.[index]) ||
    draftFiles.length !== operation.files.length ||
    draftFiles.some((file, index) => file !== operation.files[index])
  const date = useWatch({ control: form.control, name: 'date' })
  const selectedTrip = trips.find((item) => item.id === trip)
  const amount = form.register('amount')
  function attach(list: FileList | null) {
    if (!list || !createAttachment) return
    setFileIssue(undefined)
    const chosen = Array.from(list)
    if (
      serverFiles &&
      storedFileCount + files.length + chosen.length > FINANCE_ATTACHMENT_COUNT_LIMIT
    ) {
      setFileIssue('tooManyAttachments')
      return
    }
    if (serverFiles && chosen.some((file) => file.size > FINANCE_ATTACHMENT_MAX_BYTES)) {
      setFileIssue('attachmentTooLarge')
      return
    }
    const additions = chosen.map(createAttachment)
    setFiles((current) => [...current, ...additions])
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent
        closeLabel={t('close')}
        initialFocus={amountInput}
        className="flex max-h-[calc(100dvh-1rem)] flex-col sm:max-w-lg max-sm:[&>[data-slot=dialog-close]]:size-11"
      >
        <DialogHeader className={manage ? 'sr-only' : undefined}>
          {!manage && (
            <DialogTitle className={operation ? undefined : 'sr-only'}>{t(kind)}</DialogTitle>
          )}
          {!operation && !manage && (
            <OperationKind kind={kind} change={setKind} pending={pending} />
          )}
          <DialogDescription className={manage ? 'sr-only' : 'max-sm:sr-only'}>
            {t(createAttachment && !serverFiles ? 'demo' : 'journalEntryHint')}
          </DialogDescription>
        </DialogHeader>
        {manage && management && (
          <CatalogManager
            group={manage}
            items={catalogs[manage]}
            management={management}
            back={() => setManage(undefined)}
            renamed={(from, to) => {
              const replace = (choice?: Choice) =>
                choice && financeCatalogNameKey(choice.value) === financeCatalogNameKey(from)
                  ? { value: to }
                  : choice
              if (manage === 'merchant') setMerchant(replace)
              else setCategories((prior) => ({ ...prior, [manage]: replace(prior[manage]) }))
              setManage(undefined)
              toast.add({ type: 'success', title: t('catalogUpdated') })
            }}
          />
        )}
        <form
          className={manage ? 'hidden' : 'flex min-h-0 flex-col gap-4'}
          onSubmit={form.handleSubmit((values) => {
            if (!canSave || pending || linkDraft.trim()) return
            if (
              serverFiles &&
              files.length &&
              storedFileCount + files.length > FINANCE_ATTACHMENT_COUNT_LIMIT
            ) {
              setFileIssue('tooManyAttachments')
              return
            }
            const moment = values.date + 'T' + values.time
            save({
              id: operation?.id ?? state.draftId ?? crypto.randomUUID(),
              kind,
              at: moment,
              instant: moment === operation?.at ? operation.instant : undefined,
              amount: amountInCents(values.amount),
              category: resolvedCategory,
              merchant: kind === 'expense' ? resolvedMerchant : undefined,
              description: values.description.trim(),
              note: values.note.trim(),
              account,
              trip: kind === 'expense' ? trip : undefined,
              receiptLinks: createAttachment && !serverFiles ? undefined : receiptLinks,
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
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? id + '-amount-error' : undefined}
              />
              {errors.amount && (
                <p id={id + '-amount-error'} role="alert" className="text-danger">
                  {t('invalidAmount')}
                </p>
              )}
            </div>
            <ChoicePicker
              key={kind}
              label={t(kind === 'income' ? 'project' : 'category')}
              items={catalogs[kind]}
              choice={category}
              favorites={favorites[kind]}
              manage={management ? () => setManage(kind) : undefined}
              toggleFavorite={(value) => toggleFavorite(kind, value)}
              change={(choice) => setCategories((prior) => ({ ...prior, [kind]: choice }))}
              optional
            />
            {kind === 'expense' ? (
              <ChoicePicker
                label={t('place')}
                items={catalogs.merchant}
                choice={merchant}
                preferred={scope && categoryPlaces ? (places?.items ?? []) : undefined}
                favorites={places?.favorites ?? []}
                favoriteLimit={3}
                manage={management ? () => setManage('merchant') : undefined}
                toggleFavorite={
                  scope ? (value) => toggleFavorite('merchant', value, scope) : undefined
                }
                change={setMerchant}
                optional
              />
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor={id + '-description'}>{t('description')}</Label>
                <Input id={id + '-description'} {...form.register('description')} />
              </div>
            )}
            {kind === 'expense' && selectedTrip && (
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
                  change={(value) => form.setValue('date', value, { shouldDirty: true })}
                />
                <Label className="grid gap-1.5">
                  {t('time')}
                  <Input type="time" required {...form.register('time')} />
                </Label>
              </div>
              {accounts.length > 0 && (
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
              )}
              {kind === 'expense' && trips.length > 0 && (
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
            {createAttachment && (
              <div className="relative grid justify-items-center gap-1 rounded-lg border border-dashed border-line-strong bg-muted/40 px-4 py-4 text-center shadow-xs hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                <UploadCloudIcon aria-hidden="true" className="size-5 text-muted-foreground" />
                <Label htmlFor={id + '-files'}>{t('chooseFiles')}</Label>
                <p id={id + '-file-hint'} className="text-xs text-muted-foreground">
                  {serverFiles
                    ? t('privateFileHint', {
                        count: FINANCE_ATTACHMENT_COUNT_LIMIT,
                        size: FINANCE_ATTACHMENT_MAX_MIB,
                      })
                    : t('fileHint')}
                </p>
                <Input
                  id={id + '-files'}
                  aria-describedby={id + '-file-hint'}
                  className="absolute inset-0 h-full cursor-pointer opacity-0"
                  type="file"
                  multiple
                  accept={
                    serverFiles
                      ? 'image/jpeg,image/png,image/webp,application/pdf'
                      : 'image/*,application/pdf'
                  }
                  onChange={(event) => {
                    attach(event.currentTarget.files)
                    event.currentTarget.value = ''
                  }}
                />
              </div>
            )}
            {fileIssue && (
              <p role="alert" className="text-sm text-danger">
                {fileIssue === 'attachmentTooLarge'
                  ? t('attachmentTooLarge', { size: FINANCE_ATTACHMENT_MAX_MIB })
                  : t('tooManyAttachments', { count: FINANCE_ATTACHMENT_COUNT_LIMIT })}
              </p>
            )}
            <Attachments files={files} remove={setPendingFile} />
            {storedAttachments}
            {(!createAttachment || serverFiles) && (
              <ReceiptLinksEditor
                links={receiptLinks}
                change={setReceiptLinks}
                draft={linkDraft}
                changeDraft={setLinkDraft}
              />
            )}
          </div>
          {getErrorCode(error) === FINANCE_ATTACHMENT_LIMIT_REACHED ? (
            <p role="alert" className="text-sm text-danger">
              {t('tooManyAttachments', { count: FINANCE_ATTACHMENT_COUNT_LIMIT })}
            </p>
          ) : (
            <ApiErrorAlert error={error} />
          )}
          {localSaveError && (
            <p role="alert" className="text-sm text-danger">
              {t('offlineLocalError')}
            </p>
          )}
          <DialogFooter className="shrink-0">
            {operation && remove && (
              <Button
                type="button"
                variant="outline"
                className="max-sm:min-h-11"
                onClick={() => setConfirm(true)}
              >
                {t('deleteOperation')}
              </Button>
            )}
            <Button
              type="submit"
              disabled={!canSave || pending || Boolean(linkDraft.trim())}
              className="finance-preview-action max-sm:h-12"
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
        {pendingFile && (
          <ConfirmDialog
            open
            backdrop={{ forceRender: true }}
            onOpenChange={(open) => {
              if (!open) setPendingFile(undefined)
            }}
            title={
              <span className="block truncate" title={pendingFile.name}>
                {t('removeFile', { name: pendingFile.name })}
              </span>
            }
            description={t('removeFileHint')}
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            variant="destructive"
            onConfirm={() => {
              if (!operation?.files.some((file) => file.url === pendingFile.url)) {
                discardAttachment?.(pendingFile.url)
              }
              setFiles((current) => current.filter((file) => file.url !== pendingFile.url))
              setPendingFile(undefined)
            }}
          />
        )}
        {operation && remove && (
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            backdrop={{ forceRender: true }}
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
