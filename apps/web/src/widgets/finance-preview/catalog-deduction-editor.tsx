import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeCatalogSearchKey, type FinanceDeductionTarget } from '@amcore/shared'

import { getErrorStatus } from '@/shared/api/errors'
import type { QueryOwner } from '@/shared/api/query-session'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/shared/ui/combobox'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Label } from '@/shared/ui/label'
import { Skeleton } from '@/shared/ui/skeleton'
import { toast } from '@/shared/ui/toast'

import { useCatalogEntries, useCatalogGroups } from './catalog-resource'
import { useDeductionLink } from './deduction-link-resource'

type Choice = { target: FinanceDeductionTarget | null; label: string }
const targetKey = (target: Choice['target']) => (target ? target.kind + ':' + target.id : '')

export function CatalogDeductionEditor({
  owner,
  expenseId,
  disabled,
}: {
  owner: QueryOwner
  expenseId: string
  disabled: boolean
}) {
  const t = useTranslations('financePreview.deductionEditor')
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [candidate, setCandidate] = useState<Choice>()
  const [confirmation, setConfirmation] = useState<{ choice: Choice; expected: Choice['target'] }>()
  const [savedLabel, setSavedLabel] = useState<Choice>()
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const { current, currentLink, links, save } = useDeductionLink(owner, expenseId)
  const groups = useCatalogGroups(owner, 'income')
  const term = useDebouncedValue(search.trim(), 220)
  const entries = useCatalogEntries(owner, { kind: 'income', query: term || undefined })
  const groupNames = new Map((groups.data ?? []).map(({ id, name }) => [id, name]))
  const none: Choice = { target: null, label: t('none') }
  const options: Choice[] = [
    none,
    ...(groups.data ?? [])
      .filter(({ name }) => financeCatalogSearchKey(name).includes(financeCatalogSearchKey(term)))
      .map(({ id, name }) => ({
        target: { kind: 'group', id } as const,
        label: t('group', { name }),
      })),
    ...(entries.data?.pages.flatMap(({ items }) =>
      items.map(({ id, name, groupId }) => {
        const group = groupNames.get(groupId ?? '')
        return {
          target: { kind: 'category', id } as const,
          label: group ? t('groupProject', { name, group }) : t('project', { name }),
        }
      })
    ) ?? []),
  ]
  const byKey = new Map(options.map((choice) => [targetKey(choice.target), choice]))
  const namedLink = currentLink?.targetName
    ? currentLink.target.kind === 'group'
      ? t('group', { name: currentLink.targetName })
      : currentLink.targetGroupName
        ? t('groupProject', { name: currentLink.targetName, group: currentLink.targetGroupName })
        : t('project', { name: currentLink.targetName })
    : undefined
  const currentLabel =
    namedLink ??
    byKey.get(targetKey(current))?.label ??
    (savedLabel && targetKey(savedLabel.target) === targetKey(current)
      ? savedLabel.label
      : t('linked'))
  const blocked = disabled || save.isPending || needsRefresh || Boolean(links.error)
  const busyChoices = search.trim() !== term || entries.isPending || groups.isPending

  function propose(choice: Choice) {
    if (blocked || targetKey(choice.target) === targetKey(current)) return
    setCandidate(choice)
    setConfirmation({ choice, expected: current })
  }

  async function refreshLink() {
    setNeedsRefresh(true)
    const result = await links.refetch()
    if (result.isSuccess) setNeedsRefresh(false)
  }

  function apply(change: NonNullable<typeof confirmation>) {
    const { choice, expected } = change
    save.mutate(
      { target: choice.target, expectedTarget: expected },
      {
        onSuccess: () => {
          setSavedLabel(choice)
          setCandidate(undefined)
          toast.add({ type: 'success', title: t('saved') })
        },
        onError: () => void refreshLink(),
      }
    )
  }

  return (
    <div className="space-y-2" data-deduction-editor>
      <Label htmlFor={id}>{t('label')}</Label>
      {links.isPending && <Skeleton className="h-11 w-full" />}
      {links.data && (
        <Combobox
          disabled={blocked}
          open={open}
          onOpenChange={(visible) => {
            setOpen(visible)
            if (!visible) setSearch('')
          }}
          filter={null}
          items={options.map(({ target }) => targetKey(target))}
          value={targetKey(current)}
          itemToStringLabel={(value) => byKey.get(value)?.label ?? currentLabel}
          onInputValueChange={setSearch}
          onValueChange={(value) => {
            const choice = value === null ? undefined : byKey.get(value)
            if (choice) propose(choice)
          }}
        >
          <ComboboxTrigger ref={trigger} id={id} className="min-h-11 w-full">
            {currentLabel}
          </ComboboxTrigger>
          <ComboboxContent aria-label={t('label')}>
            <ComboboxInput aria-label={t('search')} placeholder={t('search')} maxLength={120} />
            <ApiErrorAlert error={entries.error ?? groups.error} />
            {busyChoices && (
              <p role="status" className="px-3 py-2 text-sm">
                {t('loading')}
              </p>
            )}
            <ComboboxEmpty>{!busyChoices && t('noResults')}</ComboboxEmpty>
            <ComboboxList className="max-h-52 overflow-y-auto">
              {(value: string) => (
                <ComboboxItem key={value} value={value} className="min-h-11 whitespace-normal">
                  {byKey.get(value)?.label}
                </ComboboxItem>
              )}
            </ComboboxList>
            {entries.hasNextPage && (
              <Button
                type="button"
                variant="ghost"
                disabled={entries.isFetching}
                onClick={() => void entries.fetchNextPage()}
              >
                {t('more')}
              </Button>
            )}
          </ComboboxContent>
        </Combobox>
      )}
      <ApiErrorAlert
        error={links.error ?? (getErrorStatus(save.error) === 409 ? null : save.error)}
      />
      {getErrorStatus(save.error) === 409 && (
        <p role="alert" className="text-sm">
          {t('conflict')}
        </p>
      )}
      {(links.isError || (needsRefresh && !links.isFetching)) && (
        <Button
          type="button"
          variant="outline"
          disabled={links.isFetching}
          onClick={() => void refreshLink()}
        >
          {t('retryRead')}
        </Button>
      )}
      {candidate &&
        save.isError &&
        !blocked &&
        targetKey(candidate.target) !== targetKey(current) && (
          <Button type="button" variant="outline" onClick={() => propose(candidate)}>
            {t('reviewAgain')}
          </Button>
        )}
      {save.isPending && (
        <p role="status" className="text-sm">
          {t('saving')}
        </p>
      )}
      <ConfirmDialog
        backdrop={{ forceRender: true }}
        open={Boolean(confirmation)}
        onOpenChange={(visible) => {
          if (!visible) setConfirmation(undefined)
        }}
        finalFocus={trigger}
        title={t(confirmation?.choice.target ? 'confirmTitle' : 'removeTitle')}
        description={t('confirmText', { target: confirmation?.choice.label ?? '' })}
        confirmLabel={t('confirm')}
        cancelLabel={t('cancel')}
        onConfirm={() => {
          if (confirmation) apply(confirmation)
        }}
      />
    </div>
  )
}
