import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeCatalogNameKey, type FinanceTag } from '@amcore/shared'
import { HashIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { useIsMobile } from '@/shared/hooks/use-mobile'
import { useDebouncedValue } from '@/shared/lib/use-debounced-value'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { SearchField } from '@/shared/ui/search-field'

import { useTagManagement } from './tag-management'
import { useFinanceTags } from './tag-resource'

export type DraftTag = { id?: string; name: string }

export function TagPicker({
  owner,
  values,
  change,
}: {
  owner: QueryOwner
  values: DraftTag[]
  change: (tags: DraftTag[]) => void
}) {
  const t = useTranslations('financePreview.tags')
  const finance = useTranslations('financePreview')
  const closeLabel = finance('close')
  const mobile = useIsMobile()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [newName, setNewName] = useState<string>()
  const [managing, setManaging] = useState(false)
  const [editing, setEditing] = useState<FinanceTag>()
  const [detaching, setDetaching] = useState<DraftTag>()
  const [deleting, setDeleting] = useState<FinanceTag>()
  const name = (newName ?? query).trim()
  const search = useDebouncedValue(name, 250)
  const tags = useFinanceTags(owner, search, open)
  const matches = tags.data?.pages.flatMap(({ items }) => items) ?? []
  const exact = tags.data?.pages[0]?.exact === true
  const selected = (tag: DraftTag) =>
    values.some((value) =>
      tag.id && value.id
        ? value.id === tag.id
        : financeCatalogNameKey(value.name) === financeCatalogNameKey(tag.name)
    )
  const searchSettled = Boolean(name && name === search && tags.isSuccess && !tags.isFetching)
  const canCreate =
    newName !== undefined && searchSettled && !exact && values.length < 20 && !selected({ name })
  const mutation = useTagManagement(owner, ({ tag, remove }) => {
    change(values.flatMap((value) => (value.id !== tag.id ? [value] : remove ? [] : [tag])))
    setEditing(undefined)
    setDeleting(undefined)
    setQuery('')
  })
  function toggle(tag: DraftTag) {
    if (selected(tag))
      change(
        values.filter((value) =>
          tag.id && value.id
            ? value.id !== tag.id
            : financeCatalogNameKey(value.name) !== financeCatalogNameKey(tag.name)
        )
      )
    else if (values.length < 20) change([...values, tag])
  }
  function show(next: boolean) {
    if (!next && mutation.isPending) return
    setOpen(next)
    if (!next) {
      setQuery('')
      setNewName(undefined)
      setManaging(false)
      setEditing(undefined)
      setDeleting(undefined)
      setDetaching(undefined)
      mutation.reset()
    }
  }

  function cancelEdit() {
    setEditing(undefined)
    setDeleting(undefined)
    setDetaching(undefined)
    mutation.reset()
  }

  function createTag() {
    if (!canCreate) return
    toggle({ name })
    show(false)
  }

  const content =
    newName !== undefined ? (
      <div className="space-y-3 max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11">
        <Input
          id={id + '-new'}
          aria-label={t('name')}
          value={newName}
          maxLength={80}
          onChange={(event) => setNewName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            createTag()
          }}
        />
        {searchSettled && (exact || selected({ name })) && (
          <p role="status" className="text-sm text-destructive">
            {t('duplicate')}
          </p>
        )}
        <ApiErrorAlert error={tags.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setNewName(undefined)}>
            {t('cancel')}
          </Button>
          <Button type="button" disabled={!canCreate} onClick={createTag}>
            {t('create')}
          </Button>
        </div>
      </div>
    ) : editing || deleting || (open && detaching) ? (
      <div className="space-y-3 max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11">
        <h3 className="font-semibold">
          {deleting
            ? t('deleteName', { name: deleting.name })
            : detaching
              ? t('detachConfirm', { name: detaching.name })
              : t('rename')}
        </h3>
        {editing && (
          <div className="space-y-2">
            <Label htmlFor={id + '-rename'}>{t('name')}</Label>
            <Input
              id={id + '-rename'}
              maxLength={80}
              value={editing.name}
              disabled={mutation.isPending}
              onChange={(event) => setEditing({ ...editing, name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                if (editing.name.trim() && !mutation.isPending) mutation.mutate({ tag: editing })
              }}
            />
          </div>
        )}
        {deleting && <p className="text-sm text-muted-foreground">{t('deleteHint')}</p>}
        {detaching && <p className="text-sm text-muted-foreground">{t('detachHint')}</p>}
        <ApiErrorAlert error={mutation.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={cancelEdit}
          >
            {t('cancel')}
          </Button>
          {editing && (
            <Button
              type="button"
              disabled={mutation.isPending || !editing.name.trim()}
              onClick={() => mutation.mutate({ tag: editing })}
            >
              {t('save')}
            </Button>
          )}
          {detaching && (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                toggle(detaching)
                setDetaching(undefined)
              }}
            >
              {t('detachAction')}
            </Button>
          )}
          {deleting && (
            <Button
              type="button"
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ tag: deleting, remove: true })}
            >
              {t('delete')}
            </Button>
          )}
        </div>
      </div>
    ) : (
      <div className="space-y-3 max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchField
              id={id}
              className="max-md:[&_input]:h-11 max-md:[&_button]:size-11 max-md:[&_input]:pe-12"
              name="tag-search"
              label={t('search')}
              clearLabel={t('clear')}
              placeholder={t('search')}
              value={query}
              maxLength={80}
              onValueChange={setQuery}
              onClear={() => setQuery('')}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault()
              }}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            className="max-md:size-11"
            aria-label={t('create')}
            title={t('create')}
            disabled={values.length >= 20}
            onClick={() => setNewName(query.trim())}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </div>
        <ApiErrorAlert error={tags.error ?? mutation.error} />
        {tags.isFetching && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('loading')}
          </p>
        )}
        {searchSettled && matches.length === 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('notFound')}
          </p>
        )}
        <ul className="max-h-48 divide-y overflow-y-auto empty:hidden">
          {matches.map((tag) => (
            <li key={tag.id} className="flex min-h-11 items-center gap-2">
              {managing ? (
                <>
                  <span className="min-w-0 flex-1 wrap-anywhere">{tag.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="max-md:size-11"
                    aria-label={t('rename')}
                    title={t('rename')}
                    onClick={() => {
                      mutation.reset()
                      setEditing(tag)
                    }}
                  >
                    <PencilIcon aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="max-md:size-11"
                    aria-label={t('delete')}
                    title={t('delete')}
                    onClick={() => {
                      mutation.reset()
                      setDeleting(tag)
                    }}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                </>
              ) : (
                <>
                  <Checkbox
                    id={id + tag.id}
                    checked={selected(tag)}
                    disabled={!selected(tag) && values.length >= 20}
                    onCheckedChange={() => (selected(tag) ? setDetaching(tag) : toggle(tag))}
                  />
                  <Label className="min-h-11 flex-1 wrap-anywhere" htmlFor={id + tag.id}>
                    {tag.name}
                  </Label>
                </>
              )}
            </li>
          ))}
        </ul>
        {tags.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            disabled={tags.isFetchingNextPage}
            onClick={() => void tags.fetchNextPage()}
          >
            {finance('loadMoreJournal')}
          </Button>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setManaging(!managing)
              setQuery('')
            }}
          >
            {t(managing ? 'pick' : 'manage')}
          </Button>
          <Button type="button" onClick={() => show(false)}>
            {t('done')}
          </Button>
        </div>
      </div>
    )
  const trigger = (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      className="max-md:size-11"
      aria-label={t('add')}
      title={t('add')}
    >
      <PlusIcon aria-hidden="true" />
    </Button>
  )

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{t('label')}</h3>
      <div className="flex flex-wrap items-center gap-2">
        {values.map((tag) => (
          <Button
            key={tag.id ?? tag.name}
            type="button"
            size="sm"
            className="max-md:min-h-11"
            variant="outline"
            aria-label={t('detach', { name: tag.name })}
            onClick={() => setDetaching(tag)}
          >
            <HashIcon aria-hidden="true" className="size-3 text-muted-foreground" />
            {tag.name} ×
          </Button>
        ))}
        {mobile ? (
          <Drawer open={open} onOpenChange={show} swipeDirection="down">
            <DrawerTrigger render={trigger} />
            <DrawerContent closeLabel={closeLabel}>
              <DrawerTitle>{t('label')}</DrawerTitle>
              {content}
            </DrawerContent>
          </Drawer>
        ) : (
          <Dialog open={open} onOpenChange={show}>
            <DialogTrigger render={trigger} />
            <DialogContent
              closeLabel={closeLabel}
              backdrop={{ forceRender: true }}
              className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
            >
              <DialogTitle className="pe-8">{t('label')}</DialogTitle>
              {content}
            </DialogContent>
          </Dialog>
        )}
      </div>
      {!open && detaching && (
        <ConfirmDialog
          footerClassName="border-t-0"
          open
          backdrop={{ forceRender: true }}
          onOpenChange={(next) => {
            if (!next) setDetaching(undefined)
          }}
          title={t('detachConfirm', { name: detaching.name })}
          description={t('detachHint')}
          confirmLabel={t('detachAction')}
          cancelLabel={t('cancel')}
          variant="destructive"
          onConfirm={() => toggle(detaching)}
        />
      )}
    </div>
  )
}
