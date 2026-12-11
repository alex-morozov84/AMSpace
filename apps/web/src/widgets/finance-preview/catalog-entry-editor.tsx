import { useTranslations } from 'next-intl'
import type { FinanceCatalogRenameImpact } from '@amcore/shared'
import { ArrowLeftIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/shared/ui/combobox'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { CatalogLinksEditor } from './catalog-links-editor'
import type { Draft, Entry } from './catalog-mutation'

export function CatalogEntryEditor({
  draft,
  id,
  owner,
  entries,
  groups,
  busy,
  persisted,
  duplicateName,
  impact,
  error,
  updateDraft,
  changeName,
  save,
  close,
  archiveOrDelete,
}: {
  draft: Draft
  id: string
  owner?: QueryOwner
  entries: Entry[]
  groups: { value: string; label: string }[]
  busy: boolean
  persisted: boolean
  duplicateName: boolean
  impact?: FinanceCatalogRenameImpact
  error: unknown
  updateDraft: (draft: Draft) => void
  changeName: (name: string) => void
  save: () => void
  close: () => void
  archiveOrDelete: () => void
}) {
  const t = useTranslations('financePreview.catalogPrototype')
  const finance = useTranslations('financePreview')
  const groupLabel = (value: string) =>
    groups.find((option) => option.value === value)?.label ?? t('noGroup')
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <header className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 md:hidden"
          aria-label={t('backToList')}
          onClick={close}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <h3 className="min-w-0 wrap-anywhere text-lg font-semibold">
          {draft.name || t(draft.kind === 'seller' ? 'seller' : draft.kind)}
        </h3>
      </header>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!busy) save()
        }}
      >
        <div className="space-y-2">
          <Label htmlFor={id}>{t('name')}</Label>
          <Input
            id={id}
            value={draft.name}
            required
            maxLength={120}
            disabled={busy || draft.archived}
            aria-invalid={duplicateName || undefined}
            aria-describedby={duplicateName ? id + '-name-error' : undefined}
            onChange={(event) => changeName(event.target.value)}
          />
          {duplicateName && (
            <p id={id + '-name-error'} role="alert" className="text-sm text-destructive">
              {t(
                draft.kind === 'seller'
                  ? 'duplicatePlace'
                  : draft.kind === 'group'
                    ? 'duplicateGroup'
                    : 'duplicateCategory'
              )}
            </p>
          )}
        </div>
        {draft.kind === 'category' && !draft.archived && (
          <div className="space-y-2">
            <Label htmlFor={id + '-group'}>{t('group')}</Label>
            <Combobox
              items={groups.map(({ value }) => value)}
              itemToStringLabel={groupLabel}
              value={draft.group ?? ''}
              onValueChange={(group) => {
                if (group !== null) updateDraft({ ...draft, group })
              }}
            >
              <ComboboxTrigger id={id + '-group'} className="min-h-11 w-full">
                {groupLabel(draft.group ?? '')}
              </ComboboxTrigger>
              <ComboboxContent aria-label={t('group')}>
                <ComboboxInput aria-label={t('searchGroups')} placeholder={t('searchGroups')} />
                <ComboboxList className="max-h-48 overflow-y-auto">
                  {(group: string) => (
                    <ComboboxItem key={group} value={group}>
                      {groupLabel(group)}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        )}
        {draft.kind !== 'group' && !draft.archived && (
          <CatalogLinksEditor
            key={draft.id}
            id={id}
            owner={owner}
            relatedTo={draft.original?.id}
            kind={draft.kind === 'seller' ? 'expense' : 'merchant'}
            disabled={busy}
            entries={entries}
            label={t(draft.kind === 'seller' ? 'linkedCategories' : 'linkedPlaces')}
            searchLabel={t(draft.kind === 'seller' ? 'searchCategories' : 'searchPlaces')}
            favoriteLabel={(name) =>
              draft.kind === 'seller'
                ? t('favoriteInCategory', { category: name })
                : t('favoritePlace', { place: name })
            }
            links={draft.links ?? {}}
            change={(links) => updateDraft({ ...draft, links })}
          />
        )}
        {!duplicateName && <ApiErrorAlert error={error} />}
        {impact && draft.original && (
          <p role="status">
            {finance(impact.merge ? 'catalogMergeImpact' : 'catalogRenameImpact', {
              operations: impact.operations,
              destination: impact.destination,
              from: draft.original.name,
            })}
            {impact.merge &&
              draft.kind === 'category' &&
              ' ' +
                t('mergeGroup', {
                  group: impact.destinationGroup ?? t('noGroup'),
                })}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {persisted && (
            <Button
              type="button"
              variant="outline"
              className="me-auto text-destructive"
              disabled={busy}
              onClick={archiveOrDelete}
            >
              {!owner || draft.kind === 'group'
                ? finance('delete')
                : t(draft.archived ? 'restore' : 'archiveEntry')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={close}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={busy || draft.archived || !draft.name.trim()}>
            {impact ? finance(impact.merge ? 'catalogMerge' : 'catalogConfirmRename') : t('save')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
