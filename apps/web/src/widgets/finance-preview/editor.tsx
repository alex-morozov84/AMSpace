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
import type { QueryOwner } from '@/shared/api/query-session'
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

import { Attachments } from './attachments'
import type { CatalogTab, RenameListener } from './catalog-mutation'
import { useCatalogEntries } from './catalog-resource'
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
import { SourcePicker } from './source-picker'
import { type DraftTag, TagPicker } from './tag-picker'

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
export type EditorState = {
  account?: string
  kind: Kind
  operation?: Operation
  trip?: string
  draftId?: string
}

function sameChoice(left?: Choice, right?: Choice) {
  return left?.value === right?.value && left?.mode === right?.mode
}

export function OperationEditor({
  state,
  accounts,
  directoryMissing,
  trips,
  catalogs,
  owner,
  recent,
  favorites,
  categoryPlaces,
  openCatalog,
  suspended = false,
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
  directoryMissing?: boolean
  trips: Trip[]
  owner?: QueryOwner
  recent?: { expense: string[]; merchant: string[] }
  catalogs?: Catalogs
  favorites?: Catalogs
  categoryPlaces?: CategoryPlaces
  openCatalog?: (tab: CatalogTab, renamed: RenameListener) => void
  suspended?: boolean
  toggleFavorite: (
    group: FavoriteGroup,
    value: string,
    category?: string,
    favorite?: boolean
  ) => void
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
  const [kind, setKind] = useState(state.kind)
  const [at] = useState(() => operation?.at ?? initialAt ?? currentMoment())
  const [categories, setCategories] = useState<Partial<Record<Kind, Choice | undefined>>>({
    [state.kind]: operation?.category,
  })
  const category = categories[kind]
  const categoryResource = useCatalogEntries(owner, { kind, quick: 'true' })
  const categoryEntries = categoryResource.data?.pages[0]?.items ?? []
  const categoryItems = catalogs?.[kind] ?? categoryEntries.map(({ name }) => name)
  const categoryFavorites =
    favorites?.[kind] ?? categoryEntries.filter(({ favorite }) => favorite).map(({ name }) => name)
  const resolvedCategory = resolveCatalogChoice(category, categoryItems)
  const scope = resolvedCategory?.mode !== 'review' ? resolvedCategory?.value : undefined
  const savedCategory = resolvedCategory?.mode ? undefined : scope
  const quickPlaces = useCatalogEntries(
    owner,
    {
      kind: 'merchant',
      quick: 'true',
      relatedCategory: savedCategory,
      links: savedCategory ? 'linked' : undefined,
    },
    kind === 'expense'
  )
  const placeEntries = quickPlaces.data?.pages[0]?.items ?? []
  const places = categoryPlaces
    ? scope
      ? categoryPlaces.get(financeCatalogNameKey(scope))
      : undefined
    : {
        items: placeEntries.map(({ name }) => name),
        favorites: placeEntries.filter(({ favorite }) => favorite).map(({ name }) => name),
      }
  const [chosenSource, setSource] = useState(operation?.source)
  // After a partial upload the operation already owns the newly created source.
  const source =
    chosenSource &&
    !chosenSource.id &&
    operation?.source?.id &&
    financeCatalogNameKey(chosenSource.name) === financeCatalogNameKey(operation.source.name)
      ? operation.source
      : chosenSource
  const [merchant, setMerchant] = useState<Choice | undefined>(operation?.merchant)
  const resolvedMerchant = resolveCatalogChoice(merchant, catalogs?.merchant ?? places?.items ?? [])
  const renamed: RenameListener = (group, from, to) => {
    const update = (item?: Choice) =>
      item && financeCatalogNameKey(item.value) === financeCatalogNameKey(from)
        ? { ...item, value: to }
        : item
    if (group === 'merchant') setMerchant(update)
    else setCategories((current) => ({ ...current, [group]: update(current[group]) }))
  }
  const [placeDecision, setPlaceDecision] = useState<{ key: string; attach: boolean }>()
  const [placePrompt, setPlacePrompt] = useState<{
    category: string
    merchant: string
    decide: (attach: boolean) => void
  }>()
  function placeKey(place?: Choice) {
    return JSON.stringify([
      financeCatalogNameKey(scope ?? ''),
      financeCatalogNameKey(place?.value ?? ''),
    ])
  }
  function isLinkedPlace(value: string) {
    if (!savedCategory) return false
    const key = financeCatalogNameKey(value)
    return categoryPlaces
      ? (places?.items.some((name) => financeCatalogNameKey(name) === key) ?? false)
      : placeEntries.some(({ name, linked }) => linked && financeCatalogNameKey(name) === key)
  }
  function needsPlaceDecision(place?: Choice) {
    return Boolean(
      owner &&
      kind === 'expense' &&
      scope &&
      place?.value &&
      place.mode !== 'review' &&
      placeDecision?.key !== placeKey(place) &&
      !isLinkedPlace(place.value) &&
      !(sameChoice(place, operation?.merchant) && sameChoice(resolvedCategory, operation?.category))
    )
  }
  function choosePlace(place: Choice, linked?: boolean) {
    const linkedToCategory = Boolean(savedCategory && linked)
    if (linkedToCategory) setPlaceDecision({ key: placeKey(place), attach: false })
    if (!scope || linkedToCategory || !needsPlaceDecision(place)) {
      setMerchant(place)
      return
    }
    setPlacePrompt({
      category: scope,
      merchant: place.value,
      decide: (attach) => {
        setMerchant(place)
        setPlaceDecision({ key: placeKey(place), attach })
      },
    })
  }
  const [tags, setTags] = useState<DraftTag[]>(operation?.tags ?? [])
  const [receiptLinks, setReceiptLinks] = useState(operation?.receiptLinks ?? [])
  const [linkDraft, setLinkDraft] = useState('')
  const [fileIssue, setFileIssue] = useState<'tooManyAttachments' | 'attachmentTooLarge'>()
  const [draftFiles, setFiles] = useState(operation?.files ?? [])
  const files = draftFiles.filter((file) => !file.id || !uploadedIds?.includes(file.id))
  const [selectedAccount, setAccount] = useState(operation?.account ?? state.account ?? '')
  const availableAccounts = accounts.filter(
    (item) =>
      (item.id === operation?.account && operation.kind === kind) ||
      (!item.archived && (kind === 'expense' ? item.allowExpense : item.allowIncome) !== false)
  )
  const account = selectedAccount
  const unchangedAccount = operation?.account === account && operation.kind === kind
  const unavailable =
    !(directoryMissing && unchangedAccount) &&
    !!account &&
    !availableAccounts.some((item) => item.id === account)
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
  const { errors, isDirty } = useFormState({ control: form.control })
  const tagsChanged = JSON.stringify(tags) !== JSON.stringify(operation?.tags ?? [])
  const canSave =
    !operation ||
    isDirty ||
    kind !== operation.kind ||
    (kind === 'income' &&
      (source?.id !== operation.source?.id ||
        (!source?.id && source?.name !== operation.source?.name))) ||
    !sameChoice(resolvedCategory, operation.category) ||
    !sameChoice(resolvedMerchant, operation.merchant) ||
    account !== (operation.account ?? '') ||
    trip !== (operation.trip ?? state.trip ?? '') ||
    (placeDecision?.attach && placeDecision.key === placeKey(resolvedMerchant)) ||
    tagsChanged ||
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
      open={!suspended}
      onOpenChange={(open, details) => {
        if (open) return
        if (pending) return details.cancel()
        close()
      }}
    >
      <DialogContent
        closeLabel={t('close')}
        initialFocus={amountInput}
        className="flex max-h-[calc(100dvh-1rem)] flex-col sm:max-w-lg max-sm:[&>[data-slot=dialog-close]]:size-11"
      >
        <DialogHeader>
          <DialogTitle className={operation ? undefined : 'sr-only'}>{t(kind)}</DialogTitle>
          {!operation && <OperationKind kind={kind} change={setKind} pending={pending} />}
          <DialogDescription className="max-sm:sr-only">
            {t(createAttachment && !serverFiles ? 'demo' : 'journalEntryHint')}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col gap-4"
          onSubmit={form.handleSubmit((values) => {
            if (unavailable || !canSave || pending || linkDraft.trim()) return
            if (
              serverFiles &&
              files.length &&
              storedFileCount + files.length > FINANCE_ATTACHMENT_COUNT_LIMIT
            ) {
              setFileIssue('tooManyAttachments')
              return
            }
            const moment = values.date + 'T' + values.time
            const row: Operation = {
              id: operation?.id ?? state.draftId ?? crypto.randomUUID(),
              kind,
              at: moment,
              instant: moment === operation?.at ? operation.instant : undefined,
              amount: amountInCents(values.amount),
              category: resolvedCategory,
              source: kind === 'income' ? source : undefined,
              merchant:
                kind === 'expense'
                  ? resolvedMerchant
                  : operation?.kind === 'income'
                    ? operation.merchant
                    : undefined,
              attachMerchant:
                placeDecision?.key === placeKey(resolvedMerchant) ? placeDecision.attach : false,
              description: values.description.trim(),
              note: values.note.trim(),
              account,
              trip: kind === 'expense' ? trip : undefined,
              tagDraft: owner && tagsChanged ? tags : undefined,
              receiptLinks: createAttachment && !serverFiles ? undefined : receiptLinks,
              files,
            }
            if (scope && resolvedMerchant && needsPlaceDecision(resolvedMerchant)) {
              setPlacePrompt({
                category: scope,
                merchant: resolvedMerchant.value,
                decide: (attach) => save({ ...row, attachMerchant: attach }),
              })
              return
            }
            save(row)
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
              label={t('category')}
              items={categoryItems}
              preferred={
                kind === 'expense'
                  ? recent?.expense && [...recent.expense, ...categoryItems]
                  : undefined
              }
              serverSearch={owner ? { owner, kind } : undefined}
              choice={category}
              favorites={categoryFavorites}
              openCatalog={
                openCatalog
                  ? () => openCatalog(kind === 'income' ? 'income' : 'categories', renamed)
                  : undefined
              }
              toggleFavorite={(value, favorite) => toggleFavorite(kind, value, undefined, favorite)}
              change={(choice) => setCategories((prior) => ({ ...prior, [kind]: choice }))}
              optional
            />
            {owner && kind === 'income' && (
              <SourcePicker
                owner={owner}
                value={source}
                change={setSource}
                manage={openCatalog ? () => openCatalog('sources', renamed) : undefined}
              />
            )}
            {kind === 'expense' ? (
              <ChoicePicker
                payee
                label={t('place')}
                items={catalogs?.merchant ?? places?.items ?? []}
                serverSearch={
                  owner ? { owner, kind: 'merchant', relatedCategory: savedCategory } : undefined
                }
                choice={merchant}
                preferred={
                  scope
                    ? (places?.items ?? [])
                    : recent?.merchant && [...recent.merchant, ...(places?.items ?? [])]
                }
                favorites={places?.favorites ?? []}
                favoriteLimit={3}
                openCatalog={openCatalog ? () => openCatalog('sellers', renamed) : undefined}
                toggleFavorite={
                  scope
                    ? (value, favorite) => toggleFavorite('merchant', value, scope, favorite)
                    : undefined
                }
                canFavorite={owner ? isLinkedPlace : undefined}
                change={setMerchant}
                choose={owner ? choosePlace : undefined}
                optional
              />
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor={id + '-description'}>{t('description')}</Label>
                <Input id={id + '-description'} {...form.register('description')} />
              </div>
            )}
            {directoryMissing && account && <p role="status">{t('directory.missing')}</p>}
            {unavailable && !directoryMissing && (
              <div role="alert" className="space-y-2 text-sm text-danger">
                <p>{t('directory.unavailable')}</p>
                <Button type="button" variant="outline" onClick={() => setAccount('')}>
                  {t('noAccount')}
                </Button>
              </div>
            )}
            {availableAccounts.length > 0 && (
              <FieldSelect
                label={t('account')}
                items={[
                  { value: '', label: t('noAccount') },
                  ...availableAccounts.map((item) => ({
                    value: item.id,
                    label: item.archived ? item.name + ' / ' + t('archived') : item.name,
                  })),
                ]}
                value={unavailable ? '' : account}
                change={setAccount}
              />
            )}
            <div className="flex flex-wrap gap-1.5 empty:hidden">
              {availableAccounts
                .filter((a) => a.favorite && !a.archived)
                .map((a) => (
                  <Button
                    type="button"
                    key={a.id}
                    size="sm"
                    className="h-auto min-h-8 max-w-full whitespace-normal wrap-anywhere max-sm:min-h-11"
                    variant={account === a.id ? 'selection' : 'outline'}
                    aria-pressed={account === a.id}
                    onClick={() => setAccount(a.id)}
                  >
                    {a.name}
                  </Button>
                ))}
            </div>
            {owner && <TagPicker owner={owner} values={tags} change={setTags} />}
            {kind === 'expense' && selectedTrip && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2">
                <span className="text-sm">{tripLabel(selectedTrip, locale)}</span>
                <Button type="button" variant="outline" onClick={() => setTrip('')}>
                  {t('noTrip')}
                </Button>
              </div>
            )}
            <Disclosure
              animated
              label={t(kind === 'expense' && trips.length > 0 ? 'detailsWithTrip' : 'details')}
              contentClassName="grid gap-3"
            >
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
          <DialogFooter className="shrink-0 border-t-0">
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
              disabled={unavailable || !canSave || pending || Boolean(linkDraft.trim())}
              className="max-sm:h-12"
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
        {placePrompt && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setPlacePrompt(undefined)
            }}
          >
            <DialogContent backdrop={{ forceRender: true }} closeLabel={t('close')}>
              <DialogTitle className="pe-8 wrap-anywhere">
                {t('attachPlacePrompt', {
                  place: placePrompt.merchant,
                  category: placePrompt.category,
                })}
              </DialogTitle>
              <DialogDescription>{t('attachPlaceHint')}</DialogDescription>
              <DialogFooter className="border-t-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    placePrompt.decide(false)
                    setPlacePrompt(undefined)
                  }}
                >
                  {t('placeOnce')}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    placePrompt.decide(true)
                    setPlacePrompt(undefined)
                  }}
                >
                  {t('chooseAndAttachPlace')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        {pendingFile && (
          <ConfirmDialog
            footerClassName="border-t-0"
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
            footerClassName="border-t-0"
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
