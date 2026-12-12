import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { FINANCE_CATALOG_DUPLICATE_NAME, type FinanceCatalogRenameImpact } from '@amcore/shared'
import { ArchiveIcon, ArrowLeftIcon, ChevronRightIcon, FolderIcon, PlusIcon } from 'lucide-react'

import { getErrorCode } from '@/shared/api/errors'
import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { DebouncedSearchField } from '@/shared/ui/debounced-search-field'
import { SearchField } from '@/shared/ui/search-field'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { toast } from '@/shared/ui/toast'

import { CatalogEntryEditor } from './catalog-entry-editor'
import { catalogGrid, CatalogListSkeleton } from './catalog-loading'
import { type Draft, type Entry, type Kind, useCatalogMutation } from './catalog-mutation'
import { useCatalogEntries, useCatalogGroups } from './catalog-resource'

export function CatalogPrototype({
  owner,
  initialTab = 'categories',
}: {
  owner?: QueryOwner
  initialTab?: 'categories' | 'sellers'
}) {
  const t = useTranslations('financePreview.catalogPrototype')
  const finance = useTranslations('financePreview')
  const [activeCategorySearch, setActiveCategorySearch] = useState('')
  const [activePlaceSearch, setActivePlaceSearch] = useState('')
  const [archiveCategorySearch, setArchiveCategorySearch] = useState('')
  const [archivePlaceSearch, setArchivePlaceSearch] = useState('')
  const id = useId()
  const [demoGroups, setGroups] = useState<Entry[]>([
    { id: 'auto', name: t('auto') },
    { id: 'food', name: t('food') },
  ])
  const [demoCategories, setCategories] = useState<Entry[]>([
    { id: 'fuel', name: t('fuel'), group: 'auto' },
    { id: 'service', name: t('maintenance'), group: 'auto' },
    { id: 'parking', name: t('parking'), group: 'auto' },
    { id: 'grocery', name: t('groceries'), group: 'food' },
    { id: 'cafe', name: t('cafe'), group: 'food' },
    { id: 'health', name: t('psychologist'), group: '' },
  ])
  const [demoSellers, setSellers] = useState<Entry[]>([
    { id: 'fuel-store', name: t('sellerFuel'), links: { fuel: { favorite: true } } },
    { id: 'grocery-store', name: t('sellerGrocery'), links: { grocery: { favorite: false } } },
    { id: 'auto-shop', name: t('sellerMaintenance') },
  ])
  const [draft, setDraft] = useState<Draft>()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [archived, setArchived] = useState(false)
  const [impact, setImpact] = useState<FinanceCatalogRenameImpact>()
  const categorySearch = archived ? archiveCategorySearch : activeCategorySearch
  const placeSearch = archived ? archivePlaceSearch : activePlaceSearch
  const setCategorySearch = archived ? setArchiveCategorySearch : setActiveCategorySearch
  const setPlaceSearch = archived ? setArchivePlaceSearch : setActivePlaceSearch
  const archive = archived ? ('true' as const) : undefined
  const categoryResource = useCatalogEntries(owner, {
    kind: 'expense',
    query: categorySearch,
    archived: archive,
  })
  const placeResource = useCatalogEntries(owner, {
    kind: 'merchant',
    query: placeSearch,
    archived: archive,
  })
  const archivedCategories = useCatalogEntries(
    owner,
    { kind: 'expense', archived: 'true' },
    !archived
  )
  const archivedPlaces = useCatalogEntries(owner, { kind: 'merchant', archived: 'true' }, !archived)
  const hasArchive = Boolean(
    archivedCategories.data?.pages[0]?.items.length || archivedPlaces.data?.pages[0]?.items.length
  )
  const groupResource = useCatalogGroups(owner)
  const groups = owner ? (groupResource.data ?? []) : demoGroups
  const categories = owner
    ? (categoryResource.data?.pages.flatMap(({ items }) =>
        items.map((item) => ({ ...item, group: item.groupId ?? '' }))
      ) ?? [])
    : demoCategories
  const sellers: Entry[] = owner
    ? (placeResource.data?.pages.flatMap(({ items }) => items) ?? [])
    : demoSellers
  const mutation = useCatalogMutation(owner, impact, setImpact, () => {
    setDraft(undefined)
    setDeleteOpen(false)
    setImpact(undefined)
  })
  const busy = mutation.isPending
  const duplicateName = getErrorCode(mutation.error) === FINANCE_CATALOG_DUPLICATE_NAME
  function selectDraft(entry?: Draft) {
    if (busy) return
    mutation.reset()
    setImpact(undefined)
    setDraft(entry)
  }
  const waitingForGroups = groupResource.isPending && !groupResource.isPaused
  const loadingCategories = Boolean(
    owner &&
    !categoryResource.isPaused &&
    !categoryResource.error &&
    (categoryResource.isPending || waitingForGroups)
  )
  function page(resource: typeof categoryResource) {
    if (!owner) return null
    if (resource.error) return <ApiErrorAlert error={resource.error} />
    if (resource.isPaused) return <p role="status">{t('searchOffline')}</p>
    if (resource.hasNextPage)
      return (
        <Button
          type="button"
          variant="outline"
          disabled={resource.isFetchingNextPage}
          onClick={() => void resource.fetchNextPage()}
        >
          {finance('loadMoreJournal')}
        </Button>
      )
    return null
  }
  const groupOptions = [
    { value: '', label: t('noGroup') },
    ...groups.map(({ id, name }) => ({ value: id, label: name })),
  ]
  const matching = (name: string, search: string) =>
    name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  const categoryGroups = loadingCategories
    ? []
    : [...groups, { id: '', name: t('noGroup') }].flatMap((group) => {
        const groupMatches = matching(group.name, categorySearch)
        const entries = categories.filter(
          (entry) =>
            entry.group === group.id &&
            (owner || groupMatches || matching(entry.name, categorySearch))
        )
        return (!archived && groupMatches && group.id) || entries.length
          ? [{ ...group, entries }]
          : []
      })
  const visiblePlaces = owner ? sellers : sellers.filter(({ name }) => matching(name, placeSearch))

  const setEntries = { group: setGroups, category: setCategories, seller: setSellers }
  const savedEntries = { group: groups, category: categories, seller: sellers }
  const savedEntry =
    draft && (owner ? draft.original : savedEntries[draft.kind].find(({ id }) => id === draft.id))

  function deleteEntry() {
    if (!draft || !savedEntry) return
    if (owner) {
      mutation.mutate({ draft, removing: true })
      return
    }
    const { id, kind } = draft
    if (kind === 'group') {
      setCategories((items) =>
        items.map((item) => (item.group === id ? { ...item, group: '' } : item))
      )
    }
    if (kind === 'category') {
      setSellers((items) =>
        items.map((item) => {
          const links = { ...item.links }
          delete links[id]
          return { ...item, links }
        })
      )
    }
    setEntries[kind]((items) => items.filter((item) => item.id !== id))
    setDeleteOpen(false)
    setDraft(undefined)
    toast.add({ type: 'success', title: t('entryDeleted', { name: savedEntry.name }) })
  }

  function add(kind: Kind, group = '') {
    setArchived(false)
    selectDraft({ kind, id: crypto.randomUUID(), name: '', group })
  }

  function save() {
    if (!draft?.name.trim()) return
    if (owner) {
      mutation.mutate({ draft })
      return
    }
    const { kind, ...entry } = draft
    const links = entry.links
    if (kind === 'category') delete entry.links
    if (kind === 'category') {
      setSellers((current) =>
        current.map((place) => ({
          ...place,
          links: { ...place.links, [entry.id]: links?.[place.id] },
        }))
      )
    }
    entry.name = entry.name.trim()
    const update = (entries: Entry[]) =>
      entries.some(({ id }) => id === entry.id)
        ? entries.map((item) => (item.id === entry.id ? entry : item))
        : [...entries, entry]
    setEntries[kind](update)
    setDraft(undefined)
    toast.add({ type: 'success', title: t('entrySaved', { name: entry.name }) })
  }

  function row(entry: Entry, kind: Kind) {
    return (
      <li key={entry.id}>
        <Button
          variant={draft?.id === entry.id ? 'selection' : 'ghost'}
          aria-current={draft?.id === entry.id || undefined}
          className="h-auto min-h-11 w-full justify-between rounded-none px-4 py-2 text-start whitespace-normal"
          onClick={() =>
            selectDraft({
              ...entry,
              original: entry,
              kind,
              links: owner
                ? {}
                : kind === 'category'
                  ? Object.fromEntries(sellers.map((place) => [place.id, place.links?.[entry.id]]))
                  : entry.links,
            })
          }
        >
          <span className="grid min-w-0 gap-1 wrap-anywhere">
            <span>{entry.name}</span>
            {kind === 'seller' && (
              <span
                className={
                  draft?.id === entry.id
                    ? 'empty:hidden text-xs text-selection-foreground'
                    : 'empty:hidden text-xs text-muted-foreground'
                }
              >
                {categories
                  .filter((category) => entry.links?.[category.id])
                  .map((category) => category.name)
                  .join(t('nameSeparator'))}
              </span>
            )}
          </span>
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </li>
    )
  }

  return (
    <section
      aria-label={t('title')}
      className="space-y-4 max-sm:px-2 max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11"
    >
      <ApiErrorAlert error={groupResource.error} />
      <div className={catalogGrid}>
        <Tabs defaultValue={initialTab} className={draft ? 'hidden gap-4 md:flex' : 'gap-4'}>
          <TabsList aria-label={t('title')}>
            <TabsTrigger value="categories">{t('categories')}</TabsTrigger>
            <TabsTrigger value="sellers">{t('sellers')}</TabsTrigger>
          </TabsList>
          <TabsContent value="categories" className="space-y-3">
            {owner ? (
              <DebouncedSearchField
                identity={archived ? 'archived-category' : 'category'}
                page={1}
                maxLength={120}
                id={id + '-categories'}
                search={categorySearch}
                onCommit={setCategorySearch}
                label={t('searchCategories')}
                placeholder={t('searchCategories')}
                clearLabel={finance('clear')}
              />
            ) : (
              <SearchField
                id={id + '-categories'}
                name="category-search"
                value={categorySearch}
                onValueChange={setCategorySearch}
                onClear={() => setCategorySearch('')}
                label={t('searchCategories')}
                placeholder={t('searchCategories')}
                clearLabel={finance('clear')}
              />
            )}
            {!archived && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => add('category')}>
                  <PlusIcon aria-hidden="true" />
                  {t('addCategory')}
                </Button>
                <Button variant="outline" onClick={() => add('group')}>
                  {t('addGroup')}
                </Button>
              </div>
            )}
            {!loadingCategories &&
              !groupResource.error &&
              categoryGroups.length === 0 &&
              (!owner || categoryResource.isSuccess) && (
                <p role="status" className="text-sm text-muted-foreground">
                  {finance('noResults')}
                </p>
              )}
            {categoryGroups.map((group) => (
              <Card key={group.id} className="gap-0 overflow-hidden py-0">
                <div className="flex min-h-12 items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2">
                  <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold wrap-anywhere">
                    {group.id && <FolderIcon className="size-4 shrink-0" aria-hidden="true" />}
                    {group.name}
                  </h3>
                  {group.id && !archived && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => selectDraft({ ...group, original: group, kind: 'group' })}
                    >
                      {t('edit')}
                    </Button>
                  )}
                </div>
                <ul className="divide-y">{group.entries.map((entry) => row(entry, 'category'))}</ul>
                {!archived && (
                  <Button
                    variant="ghost"
                    className="min-h-11 self-start px-4 text-muted-foreground"
                    onClick={() => add('category', group.id)}
                  >
                    <PlusIcon aria-hidden="true" />
                    {t('addCategory')}
                  </Button>
                )}
              </Card>
            ))}
            {loadingCategories ? (
              <CatalogListSkeleton archived={archived} />
            ) : (
              page(categoryResource)
            )}
          </TabsContent>
          <TabsContent value="sellers" className="space-y-3">
            {owner ? (
              <DebouncedSearchField
                identity={archived ? 'archived-place' : 'place'}
                page={1}
                maxLength={120}
                id={id + '-places'}
                search={placeSearch}
                onCommit={setPlaceSearch}
                label={t('searchPlaces')}
                placeholder={t('searchPlaces')}
                clearLabel={finance('clear')}
              />
            ) : (
              <SearchField
                id={id + '-places'}
                name="place-search"
                value={placeSearch}
                onValueChange={setPlaceSearch}
                onClear={() => setPlaceSearch('')}
                label={t('searchPlaces')}
                placeholder={t('searchPlaces')}
                clearLabel={finance('clear')}
              />
            )}
            {!archived && (
              <Button onClick={() => add('seller')}>
                <PlusIcon aria-hidden="true" />
                {t('addSeller')}
              </Button>
            )}
            {visiblePlaces.length ? (
              <Card className="overflow-hidden py-0">
                <ul className="divide-y">{visiblePlaces.map((entry) => row(entry, 'seller'))}</ul>
              </Card>
            ) : (
              (!owner || placeResource.isSuccess) && (
                <p role="status" className="text-sm text-muted-foreground">
                  {finance('noResults')}
                </p>
              )
            )}
            {owner && placeResource.isLoading ? (
              <CatalogListSkeleton places />
            ) : (
              page(placeResource)
            )}
          </TabsContent>
          {owner && (archived || hasArchive) && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 self-start"
              disabled={busy}
              onClick={() => {
                selectDraft()
                setArchived(!archived)
              }}
            >
              {archived ? <ArrowLeftIcon aria-hidden="true" /> : <ArchiveIcon aria-hidden="true" />}
              {t(archived ? 'showActive' : 'openArchive')}
            </Button>
          )}
        </Tabs>
        {draft ? (
          <CatalogEntryEditor
            draft={draft}
            id={id}
            owner={owner}
            entries={draft.kind === 'seller' ? categories : sellers}
            groups={groupOptions}
            busy={busy}
            persisted={Boolean(savedEntry)}
            duplicateName={duplicateName}
            impact={impact}
            error={mutation.error}
            updateDraft={setDraft}
            changeName={(name) => {
              if (duplicateName) mutation.reset()
              setImpact(undefined)
              setDraft({ ...draft, name })
            }}
            save={save}
            close={() => selectDraft()}
            archiveOrDelete={() => (draft.archived ? deleteEntry() : setDeleteOpen(true))}
          />
        ) : (
          <Card className="hidden p-5 md:grid">
            <p className="text-sm text-muted-foreground">{t('chooseEntry')}</p>
          </Card>
        )}
      </div>
      {draft && savedEntry && (
        <ConfirmDialog
          footerClassName="border-t-0"
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={t(owner && draft.kind !== 'group' ? 'archiveConfirm' : 'deleteEntry', {
            name: savedEntry.name,
          })}
          description={t(
            draft.kind === 'group' ? 'deleteGroupHint' : owner ? 'archiveHint' : 'deleteLinkHint'
          )}
          confirmLabel={owner && draft.kind !== 'group' ? t('archiveEntry') : finance('delete')}
          cancelLabel={t('cancel')}
          variant="destructive"
          onConfirm={deleteEntry}
        />
      )}
    </section>
  )
}
