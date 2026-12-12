import { useId, useState } from 'react'
import { useFormState, useWatch } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import {
  type FinanceSourceCreate,
  financeSourceCreateSchema,
  type FinanceSourceDetail,
  type FinanceSourceRef,
} from '@amcore/shared'
import { LinkIcon, StarIcon, XIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Skeleton } from '@/shared/ui/skeleton'

import { useCatalogEntries } from './catalog-resource'
import { useSaveSource, useSourceDetail } from './source-resource'

function MerchantLink({
  owner,
  name,
  merchant,
  choose,
}: {
  owner: QueryOwner
  name: string
  merchant: FinanceSourceRef | null
  choose: (item: FinanceSourceRef | null) => void
}) {
  const t = useTranslations('financePreview.sources')
  const c = useTranslations('financePreview.catalogPrototype')
  const [query, setQuery] = useState<string>()
  const search = useDebouncedValue((query ?? name).trim(), 250)
  const result = useCatalogEntries(
    owner,
    { kind: 'merchant', query: search },
    !merchant && (query !== undefined || Boolean(search))
  )
  const items = result.data?.pages.flatMap((page) => page.items) ?? []
  const match = items.find((item) => item.name.toLowerCase() === name.trim().toLowerCase())
  if (merchant)
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="wrap-anywhere">{t('linked', { name: merchant.name })}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('unlink')}
          onClick={() => choose(null)}
        >
          <XIcon />
        </Button>
      </div>
    )
  if (query === undefined)
    return (
      <Button
        type="button"
        className="h-auto min-h-9 max-w-full whitespace-normal wrap-anywhere"
        variant="outline"
        onClick={() => (match ? choose(match) : setQuery(''))}
      >
        <LinkIcon />
        {match ? t('linkName', { name: match.name }) : t('link')}
      </Button>
    )
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <Input
          aria-label={c('searchPlaces')}
          placeholder={c('searchPlaces')}
          maxLength={120}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={c('cancel')}
          onClick={() => setQuery(undefined)}
        >
          <XIcon />
        </Button>
      </div>
      <ApiErrorAlert error={result.error} />
      <div className="max-h-44 overflow-y-auto">
        {result.isPending || query.trim() !== search ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          items.map((item) => (
            <Button
              key={item.id}
              className="h-auto min-h-10 w-full justify-start whitespace-normal wrap-anywhere"
              type="button"
              variant="ghost"
              onClick={() => {
                choose(item)
                setQuery(undefined)
              }}
            >
              {item.name}
            </Button>
          ))
        )}
        {result.isSuccess && !items.length && (
          <p className="text-sm text-muted-foreground">{t('noMerchant')}</p>
        )}
        {result.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            disabled={result.isFetching}
            onClick={() => void result.fetchNextPage()}
          >
            {t('more')}
          </Button>
        )}
      </div>
    </div>
  )
}

const contactFields = ['contact', 'phone', 'telegram', 'email', 'note'] as const
type ContactField = (typeof contactFields)[number]

function formatContact(field: ContactField, raw: string) {
  const value = raw.trim()
  if (field === 'telegram') {
    const match = /^(?:(?:https?:\/\/)?t\.me\/|@)?([a-z0-9_]{1,32})\/?$/i.exec(value)
    if (match) return '@' + match[1]
  }
  if (field === 'phone' && /^\+?[\d ()-]+$/.test(value)) {
    const digits = value.replace(/[ ()-]/g, '')
    if (/^(?:\+?7|8)\d{10}$/.test(digits))
      return digits.replace(/^(?:\+?7|8)(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 ($1) $2-$3-$4')
  }
  return value || null
}

function initialValues(row?: FinanceSourceDetail): FinanceSourceCreate {
  return {
    name: row?.name ?? '',
    favorite: row?.favorite ?? false,
    merchantId: row?.merchant?.id ?? null,
    contact: row?.contact ?? null,
    phone: formatContact('phone', row?.phone ?? ''),
    email: row?.email ?? null,
    telegram: formatContact('telegram', row?.telegram ?? ''),
    note: row?.note ?? null,
  }
}
type Props = { owner: QueryOwner; close: () => void }
export function SourceEditor({ owner, id, close }: Props & { id?: string }) {
  const detail = useSourceDetail(owner, id)
  const t = useTranslations('financePreview.sources')
  const c = useTranslations('financePreview.catalogPrototype')
  if (id && !detail.data)
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent closeLabel={c('close')}>
          <DialogTitle>{t('title')}</DialogTitle>
          {detail.error ? (
            <>
              <ApiErrorAlert error={detail.error} />
              <Button onClick={() => void detail.refetch()}>{t('retry')}</Button>
            </>
          ) : detail.isPaused ? (
            <p>{c('searchOffline')}</p>
          ) : (
            <div aria-busy="true" className="space-y-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-48" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    )
  return <SourceForm owner={owner} close={close} row={detail.data} />
}

function SourceForm({ owner, close, row }: Props & { row?: FinanceSourceDetail }) {
  const [original] = useState(row)
  const [initial] = useState(() => initialValues(original))
  const [merchant, setMerchant] = useState(original?.merchant ?? null)
  const [details, setDetails] = useState(() => contactFields.some((field) => initial[field]))
  const [confirm, setConfirm] = useState<'discard' | 'archive' | 'rename'>()
  const t = useTranslations('financePreview.sources')
  const c = useTranslations('financePreview.catalogPrototype')
  const f = useTranslations('financePreview')
  const id = useId()
  const save = useSaveSource(owner, close)
  const form = useLocalizedForm(financeSourceCreateSchema, { defaultValues: initial })
  const placeholders = {
    phone: t('phoneExample'),
    telegram: t('telegramExample'),
    email: t('emailExample'),
  }
  const { errors } = useFormState({ control: form.control })
  const values = useWatch({ control: form.control })
  const name = values.name?.trim() ?? ''
  const dirty =
    name !== initial.name ||
    values.favorite !== initial.favorite ||
    values.merchantId !== initial.merchantId ||
    contactFields.some((field) => (values[field]?.trim() || null) !== initial[field])
  const busy = save.isPending
  const leave = () => (dirty ? setConfirm('discard') : close())
  const submit = form.handleSubmit(
    (data) => {
      if (!dirty || busy || original?.archived) return
      if (original) {
        if (original.operations && data.name !== original.name && confirm !== 'rename') {
          setConfirm('rename')
          return
        }
        save.mutate({
          id: original.id,
          data: {
            name: data.name,
            merchantId: data.merchantId,
            ...Object.fromEntries(
              [...contactFields, 'favorite' as const]
                .filter((field) => data[field] !== initial[field])
                .map((field) => [field, data[field]])
            ),
            expectedName: original.name,
            expectedOperations: original.operations,
            expectedMerchantId: initial.merchantId,
          },
        })
      } else save.mutate({ data })
      setConfirm(undefined)
    },
    () => setDetails(true)
  )
  function archive() {
    if (original) save.mutate({ id: original.id, data: { archived: !original.archived } })
    setConfirm(undefined)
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
          <DialogTitle className="pe-8">{t(original ? 'title' : 'add')}</DialogTitle>
          <form noValidate onSubmit={submit} className="flex min-h-0 flex-col gap-4">
            <div className="min-h-0 space-y-4 overflow-y-auto p-1">
              <fieldset className="min-w-0 space-y-4" disabled={busy || original?.archived}>
                <div className="space-y-1.5">
                  <Label htmlFor={id}>{c('name')}</Label>
                  <div className="flex items-center gap-2">
                    <Input id={id} maxLength={120} {...form.register('name')} />
                    <Button
                      type="button"
                      size="icon-lg"
                      variant="outline"
                      aria-pressed={Boolean(values.favorite)}
                      aria-label={t('favorite')}
                      onClick={() => form.setValue('favorite', !values.favorite)}
                    >
                      <StarIcon className={values.favorite ? 'fill-current text-primary' : ''} />
                    </Button>
                  </div>
                </div>
                <MerchantLink
                  owner={owner}
                  merchant={merchant}
                  name={name}
                  choose={(next) => {
                    setMerchant(next)
                    form.setValue('merchantId', next?.id ?? null)
                    if (next && !name) form.setValue('name', next.name)
                  }}
                />
                <details open={details} onToggle={(event) => setDetails(event.currentTarget.open)}>
                  <summary className="cursor-pointer py-2 text-sm font-medium">
                    {t('additional')}
                  </summary>
                  <div className="space-y-3 pt-1">
                    {contactFields.map((field) => (
                      <div className="space-y-1.5" key={field}>
                        <Label htmlFor={id + field}>{t(field)}</Label>
                        <Input
                          id={id + field}
                          type={field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
                          autoComplete="off"
                          autoCapitalize={
                            field === 'email' || field === 'telegram' ? 'none' : undefined
                          }
                          placeholder={
                            field === 'phone' || field === 'telegram' || field === 'email'
                              ? placeholders[field]
                              : undefined
                          }
                          aria-describedby={errors[field] ? id + field + '-error' : undefined}
                          maxLength={
                            field === 'note'
                              ? 2000
                              : field === 'email'
                                ? 254
                                : field === 'phone'
                                  ? 60
                                  : 120
                          }
                          aria-invalid={Boolean(errors[field])}
                          {...form.register(field, {
                            setValueAs: (v: string | null) => formatContact(field, v ?? ''),
                            onBlur: (event) => {
                              const value = formatContact(field, event.target.value)
                              form.setValue(field, value, { shouldValidate: true })
                            },
                          })}
                        />
                        {errors[field] && (
                          <p
                            id={id + field + '-error'}
                            role="alert"
                            className="text-sm text-destructive"
                          >
                            {field === 'phone'
                              ? t('phoneError')
                              : field === 'telegram'
                                ? t('telegramError')
                                : errors[field]?.message}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              </fieldset>
              <ApiErrorAlert error={save.error} />
            </div>
            <DialogFooter className="flex-row flex-wrap justify-end max-sm:gap-1 max-sm:px-2 max-sm:[&>button]:px-2">
              {original && !dirty && (
                <Button
                  type="button"
                  disabled={busy}
                  className={original.archived ? 'me-auto' : 'me-auto text-destructive'}
                  variant="ghost"
                  onClick={() => (original.archived ? archive() : setConfirm('archive'))}
                >
                  {c(original.archived ? 'restore' : 'archiveEntry')}
                </Button>
              )}
              <Button type="button" disabled={busy} variant="outline" onClick={leave}>
                {c(original?.archived ? 'close' : 'cancel')}
              </Button>
              {!original?.archived && (
                <Button type="submit" disabled={!dirty || !name || busy}>
                  {c('save')}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirm(undefined)
          }}
          title={
            confirm === 'discard'
              ? c('discardTitle')
              : confirm === 'archive'
                ? c('archiveConfirm', { name })
                : c('renameTitle')
          }
          description={
            confirm === 'discard'
              ? c('discardHint')
              : confirm === 'archive'
                ? c('archiveHint')
                : c('renameEffect', { from: initial.name, to: name }) +
                  ' ' +
                  c('affectedOperations', { operations: original?.operations ?? 0 })
          }
          variant={confirm === 'rename' ? 'default' : 'destructive'}
          confirmLabel={
            confirm === 'discard'
              ? c('discard')
              : confirm === 'archive'
                ? c('archiveEntry')
                : f('rename')
          }
          cancelLabel={c(confirm === 'discard' ? 'continueEditing' : 'cancel')}
          onConfirm={() => {
            if (confirm === 'discard') close()
            else if (confirm === 'archive') archive()
            else void submit()
          }}
        />
      )}
    </>
  )
}
