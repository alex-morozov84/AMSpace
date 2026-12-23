import { useTranslations } from 'next-intl'
import { StarIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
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
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { CatalogDeductionEditor } from './catalog-deduction-editor'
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
  dirty,
  duplicateName,
  error,
  updateDraft,
  changeName,
  linksVersion,
  saveLinks,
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
  dirty: boolean
  duplicateName: boolean
  error: unknown
  updateDraft: (draft: Draft) => void
  changeName: (name: string) => void
  linksVersion: number
  saveLinks?: () => void
  save: () => void
  close: () => void
  archiveOrDelete: () => void
}) {
  const t = useTranslations('financePreview.catalogPrototype')
  const finance = useTranslations('financePreview')
  const groupLabel = (value: string) =>
    groups.find((option) => option.value === value)?.label ?? t('noGroup')
  const canSave = dirty && !busy && !draft.archived && Boolean(draft.name.trim())
  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (open) return
        if (busy || dirty) details.cancel()
        if (!busy) close()
      }}
    >
      <DialogContent
        closeLabel={t('close')}
        className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11 max-md:[&>[data-slot=dialog-close]]:size-11"
      >
        <DialogTitle className="pe-10 text-lg font-semibold wrap-anywhere">
          {persisted
            ? t(draft.kind)
            : t(
                draft.kind === 'seller'
                  ? 'addSeller'
                  : draft.kind === 'group'
                    ? 'addGroup'
                    : 'addCategory'
              )}
        </DialogTitle>
        <form
          className="flex min-h-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (canSave) save()
          }}
        >
          <div className="-mx-1 min-h-0 space-y-4 overflow-y-auto p-1">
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
                  disabled={busy}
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
                    <ComboboxEmpty className="text-sm text-muted-foreground">
                      {finance('noResults')}
                    </ComboboxEmpty>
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
            {draft.income && draft.kind === 'category' && !draft.archived && (
              <Button
                type="button"
                variant={draft.favorite ? 'selection-soft' : 'outline'}
                disabled={busy}
                aria-pressed={Boolean(draft.favorite)}
                onClick={() => updateDraft({ ...draft, favorite: !draft.favorite })}
              >
                <StarIcon
                  aria-hidden="true"
                  className={draft.favorite ? 'fill-current' : undefined}
                />
                {t('favoriteCategory')}
              </Button>
            )}
            {owner &&
              draft.original &&
              draft.kind === 'category' &&
              !draft.income &&
              !draft.archived && (
                <CatalogDeductionEditor
                  key={draft.id}
                  owner={owner}
                  expenseId={draft.id}
                  disabled={busy}
                />
              )}
            {draft.kind !== 'group' && !draft.income && !draft.archived && (
              <CatalogLinksEditor
                key={draft.id + linksVersion}
                saveLinks={saveLinks}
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
          </div>
          <DialogFooter className="flex-row flex-wrap justify-end max-sm:gap-1 max-sm:px-2 max-sm:[&>button]:px-2">
            {persisted && !dirty && (
              <Button
                type="button"
                variant="ghost"
                className={
                  !owner || draft.kind === 'group' ? 'me-auto text-destructive' : 'me-auto'
                }
                disabled={busy}
                onClick={archiveOrDelete}
              >
                {!owner || draft.kind === 'group'
                  ? finance('delete')
                  : t(draft.archived ? 'restore' : 'archiveEntry')}
              </Button>
            )}
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              {t(draft.archived ? 'close' : 'cancel')}
            </Button>
            {!draft.archived && (
              <Button type="submit" disabled={!canSave}>
                {t('save')}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
