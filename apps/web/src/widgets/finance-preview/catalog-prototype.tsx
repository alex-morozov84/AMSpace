import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { FINANCE_CATALOG_DUPLICATE_NAME, type FinanceCatalogRenameImpact } from '@amcore/shared'
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ChevronRightIcon,
  FolderPlusIcon,
  PlusIcon,
  StarIcon,
} from 'lucide-react'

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

import { hasCatalogChanges } from './catalog-draft'
import { CatalogEntryEditor } from './catalog-entry-editor'
import { CatalogGroup } from './catalog-group'
import { catalogGrid, CatalogListSkeleton } from './catalog-loading'
import {
  type CatalogTab,
  type Draft,
  type Entry,
  type Kind,
  type RenameListener,
  useCatalogMutation,
} from './catalog-mutation'
import { useCatalogEntries, useCatalogFavorite, useCatalogGroups } from './catalog-resource'
import { SourceList } from './source-list'
export function CatalogPrototype({
  owner,
  onBack,
  onRename,
  initialTab = 'categories',
}: {
  onBack?: () => void
  owner?: QueryOwner
  initialTab?: CatalogTab
  onRename?: RenameListener
}) {
  const t = useTranslations('financePreview.catalogPrototype')
  const finance = useTranslations('financePreview')
  const [tab, setTab] = useState<CatalogTab>(initialTab)
  const income = tab === 'income'
  const categoryKind = income ? 'income' : 'expense'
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
  const [discardOpen, setDiscardOpen] = useState(false)
  const dirty = Boolean(draft && hasCatalogChanges(draft))
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [archived, setArchived] = useState(false)
  const [impact, setImpact] = useState<FinanceCatalogRenameImpact>()
  const categorySearch = archived ? archiveCategorySearch : activeCategorySearch
  const placeSearch = archived ? archivePlaceSearch : activePlaceSearch
  const setCategorySearch = archived ? setArchiveCategorySearch : setActiveCategorySearch
  const setPlaceSearch = archived ? setArchivePlaceSearch : setActivePlaceSearch
  const archive = archived ? ('true' as const) : undefined
  const catalogOwner = tab === 'sources' ? undefined : owner
  const categoryResource = useCatalogEntries(catalogOwner, {
    kind: categoryKind,
    query: categorySearch,
    archived: archive,
  })
  const placeResource = useCatalogEntries(catalogOwner, {
    kind: 'merchant',
    query: placeSearch,
    archived: archive,
  })
  const groupResource = useCatalogGroups(catalogOwner, categoryKind)
  const groups = owner ? (groupResource.data ?? []) : demoGroups
  const categories = owner
    ? (categoryResource.data?.pages.flatMap(({ items }) =>
        items.map((item) => ({ ...item, group: item.groupId ?? '' }))
      ) ?? [])
    : demoCategories
  const sellers: Entry[] = owner
    ? (placeResource.data?.pages.flatMap(({ items }) => items) ?? [])
    : demoSellers
  const [linksVersion, setLinksVersion] = useState(0)
  const mutation = useCatalogMutation(
    owner,
    setImpact,
    () => {
      setDraft(undefined)
      setDeleteOpen(false)
      setImpact(undefined)
    },
    () => {
      setDraft((current) => current && { ...current, links: {} })
      setLinksVersion((version) => version + 1)
    },
    onRename
  )
  const favorite = useCatalogFavorite(owner)
  const busy = mutation.isPending
  const duplicateName = getErrorCode(mutation.error) === FINANCE_CATALOG_DUPLICATE_NAME
  function selectDraft(entry?: Draft) {
    if (busy) return
    mutation.reset()
    setImpact(undefined)
    setDraft(entry && { ...entry, income })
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

  function add(kind: Kind, group = '', name = '') {
    setArchived(false)
    selectDraft({ kind, id: crypto.randomUUID(), name, group, initialGroup: group })
  }

  function save() {
    if (!draft?.name.trim() || !dirty || busy || draft.archived) return
    if (owner) {
      if (
        draft.income &&
        draft.kind === 'category' &&
        draft.original &&
        (draft.group || '') !== (draft.original.group || '')
      )
        setMoveOpen(true)
      else mutation.mutate({ draft })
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
    const showStar = income && kind === 'category'
    const pending = showStar && favorite.isPending && favorite.variables.id === entry.id
    const pressed = pending ? favorite.variables.favorite : Boolean(entry.favorite)
    const label = finance('favorite', { name: entry.name })
    return (
      <li key={entry.id} className="flex items-center">
        {showStar && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ms-0.5 size-11"
            aria-label={label}
            title={label}
            aria-pressed={pressed}
            focusableWhenDisabled={!archived}
            disabled={archived || favorite.isPending}
            onClick={() => favorite.mutate({ id: entry.id, favorite: !pressed })}
          >
            <StarIcon
              aria-hidden="true"
              className={pressed ? 'fill-current text-primary' : 'text-muted-foreground'}
            />
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={pending}
          className={
            'h-auto min-h-12 min-w-0 flex-1 justify-between rounded-none py-2 pe-4 text-start font-normal whitespace-normal ' +
            (showStar ? 'ps-0.5' : 'ps-4')
          }
          onClick={() => {
            const links = owner
              ? undefined
              : kind === 'category'
                ? Object.fromEntries(sellers.map((place) => [place.id, place.links?.[entry.id]]))
                : entry.links
            selectDraft({ ...entry, original: { ...entry, links }, kind, links: links ?? {} })
          }}
        >
          <span className="grid min-w-0 gap-1 wrap-anywhere">
            <span>{entry.name}</span>
            {kind === 'seller' && (
              <span className="empty:hidden text-xs text-muted-foreground">
                {categories
                  .filter((category) => entry.links?.[category.id])
                  .map((category) => category.name)
                  .join(t('nameSeparator'))}
              </span>
            )}
          </span>
          <ChevronRightIcon aria-hidden="true" className="text-muted-foreground" />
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
        {onBack && (
          <Button type="button" variant="ghost" className="-ms-3 mb-2 min-h-11" onClick={onBack}>
            <ArrowLeftIcon aria-hidden="true" className="rtl:rotate-180" />
            {finance('catalogBack')}
          </Button>
        )}
        <Tabs
          value={tab}
          onValueChange={(next) => {
            if (
              next !== 'categories' &&
              next !== 'income' &&
              next !== 'sellers' &&
              next !== 'sources'
            )
              return
            if (next !== 'sellers' && next !== tab) {
              setActiveCategorySearch('')
              setArchiveCategorySearch('')
            }
            setTab(next)
          }}
          className="gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <TabsList
              aria-label={t('title')}
              className="min-w-0 flex-1 sm:max-w-2xl max-sm:grid max-sm:grid-cols-2 max-sm:gap-0 max-sm:[&_button]:text-xs"
            >
              <TabsTrigger value="categories" className="max-sm:flex-auto max-sm:px-1 sm:px-5">
                {owner ? finance('expenses') : t('categories')}
              </TabsTrigger>
              {owner && (
                <TabsTrigger value="income" className="max-sm:flex-auto max-sm:px-1 sm:px-5">
                  {finance('incomes')}
                </TabsTrigger>
              )}
              <TabsTrigger value="sellers" className="max-sm:flex-auto max-sm:px-1 sm:px-5">
                {t('sellers')}
              </TabsTrigger>
              {owner && (
                <TabsTrigger value="sources" className="max-sm:px-1 sm:px-5">
                  {finance('sources.tab')}
                </TabsTrigger>
              )}
            </TabsList>
            {owner && (
              <Button
                variant={archived ? 'selection' : 'outline'}
                size="lg"
                aria-pressed={archived}
                aria-label={t(archived ? 'showActive' : 'openArchive')}
                title={t(archived ? 'showActive' : 'openArchive')}
                className="max-sm:size-11"
                onClick={() => setArchived(!archived)}
              >
                {archived ? (
                  <ArrowLeftIcon aria-hidden="true" />
                ) : (
                  <ArchiveIcon aria-hidden="true" />
                )}
                <span className="max-sm:hidden">{t(archived ? 'showActive' : 'archive')}</span>
              </Button>
            )}
          </div>
          {owner && (
            <TabsContent value="sources" className="space-y-3">
              {tab === 'sources' && (
                <SourceList key={String(archived)} owner={owner} archived={archived} />
              )}
            </TabsContent>
          )}
          {archived && tab !== 'sources' && (
            <h2 className="text-lg font-semibold">{t('archive')}</h2>
          )}
          <TabsContent
            key={categoryKind}
            value={income ? 'income' : 'categories'}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 max-md:basis-full">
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
              </div>
              {!archived && (
                <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
                  <Button
                    size="lg"
                    aria-label={t('addGroup')}
                    variant="outline"
                    onClick={() => add('group')}
                  >
                    <FolderPlusIcon aria-hidden="true" />
                    <span className="max-sm:hidden">{t('addGroup')}</span>
                    <span className="sm:hidden">{t('group')}</span>
                  </Button>
                  <Button size="lg" aria-label={t('addCategory')} onClick={() => add('category')}>
                    <PlusIcon aria-hidden="true" />
                    <span className="max-sm:hidden">{t('addCategory')}</span>
                    <span className="sm:hidden">{t('category')}</span>
                  </Button>
                </div>
              )}
            </div>
            {!loadingCategories &&
              !groupResource.error &&
              categoryGroups.length === 0 &&
              (!owner || categoryResource.isSuccess) && (
                <Card role="status" className="p-8 text-center text-sm text-muted-foreground">
                  {categorySearch
                    ? finance('noResults')
                    : archived
                      ? t('emptyArchive')
                      : income
                        ? t('emptyIncome')
                        : t('emptyCategories')}
                  {income && !archived && !categorySearch && (
                    <div className="flex flex-wrap justify-center gap-2">
                      {(['salary', 'freelance'] as const).map((key) => (
                        <Button
                          key={key}
                          type="button"
                          variant="outline"
                          onClick={() => add('category', '', t(key))}
                        >
                          <PlusIcon aria-hidden="true" />
                          {t(key)}
                        </Button>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            {income && <ApiErrorAlert error={favorite.error} />}
            {categoryGroups.map((group) => (
              <CatalogGroup
                key={JSON.stringify([group.id, categorySearch, archived])}
                name={group.name}
                add={archived ? undefined : () => add('category', group.id)}
                edit={
                  !archived && group.id
                    ? () => selectDraft({ ...group, original: group, kind: 'group' })
                    : undefined
                }
              >
                {group.entries.map((entry) => row(entry, 'category'))}
              </CatalogGroup>
            ))}
            {loadingCategories ? <CatalogListSkeleton income={income} /> : page(categoryResource)}
          </TabsContent>
          <TabsContent value="sellers" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1 max-md:basis-full">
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
              </div>
              {!archived && (
                <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
                  <Button size="lg" onClick={() => add('seller')}>
                    <PlusIcon aria-hidden="true" />
                    {t('addSeller')}
                  </Button>
                </div>
              )}
            </div>
            {visiblePlaces.length ? (
              <Card className="overflow-hidden py-0">
                <ul className="divide-y">{visiblePlaces.map((entry) => row(entry, 'seller'))}</ul>
              </Card>
            ) : (
              (!owner || placeResource.isSuccess) && (
                <Card role="status" className="p-8 text-center text-sm text-muted-foreground">
                  {placeSearch
                    ? finance('noResults')
                    : t(archived ? 'emptyArchive' : 'emptyPlaces')}
                </Card>
              )
            )}
            {owner && placeResource.isLoading ? (
              <CatalogListSkeleton places />
            ) : (
              page(placeResource)
            )}
          </TabsContent>
        </Tabs>
        {draft && (
          <CatalogEntryEditor
            draft={draft}
            id={id}
            owner={owner}
            entries={draft.kind === 'seller' ? categories : sellers}
            groups={groupOptions}
            busy={busy}
            persisted={Boolean(savedEntry)}
            duplicateName={duplicateName}
            error={mutation.error}
            updateDraft={setDraft}
            changeName={(name) => {
              if (duplicateName) mutation.reset()
              setImpact(undefined)
              setDraft({ ...draft, name })
            }}
            linksVersion={linksVersion}
            saveLinks={
              owner && draft.original
                ? () => mutation.mutate({ draft, linksOnly: true })
                : undefined
            }
            save={save}
            dirty={dirty}
            close={() => (dirty ? setDiscardOpen(true) : selectDraft())}
            archiveOrDelete={() => (draft.archived ? deleteEntry() : setDeleteOpen(true))}
          />
        )}
      </div>
      {draft && moveOpen && (
        <ConfirmDialog
          open
          backdrop={{ forceRender: true }}
          onOpenChange={setMoveOpen}
          title={t('moveIncomeTitle')}
          description={t('recalculateIncome')}
          confirmLabel={t('save')}
          cancelLabel={t('cancel')}
          onConfirm={() => mutation.mutate({ draft })}
        />
      )}
      {impact && draft?.original && (
        <ConfirmDialog
          open
          backdrop={{ forceRender: true }}
          scrollable
          onOpenChange={(open) => {
            if (!open) setImpact(undefined)
          }}
          title={t(impact.merge ? 'mergeTitle' : 'renameTitle')}
          description={
            <span className="wrap-anywhere">
              {t(impact.merge ? 'mergeEffect' : 'renameEffect', {
                from: draft.original.name,
                to: impact.destination,
              })}
              {impact.operations > 0 &&
                ' ' + t('affectedOperations', { operations: impact.operations })}
              {impact.merge &&
                draft.kind === 'category' &&
                ' ' + t('mergeGroup', { group: impact.destinationGroup ?? t('noGroup') })}
              {impact.merge && draft.kind === 'category' && ' ' + t('recalculateIncome')}
            </span>
          }
          confirmLabel={impact.merge ? finance('catalogMerge') : finance('rename')}
          cancelLabel={t('cancel')}
          variant={impact.merge ? 'destructive' : 'default'}
          onConfirm={() => mutation.mutate({ draft, expected: impact })}
        />
      )}
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title={t('discardTitle')}
        description={t('discardHint')}
        confirmLabel={t('discard')}
        cancelLabel={t('continueEditing')}
        variant="destructive"
        onConfirm={() => selectDraft()}
      />
      {draft && savedEntry && (
        <ConfirmDialog
          footerClassName="border-t-0"
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={t(owner && draft.kind !== 'group' ? 'archiveConfirm' : 'deleteEntry', {
            name: savedEntry.name,
          })}
          description={
            t(
              draft.kind === 'group' ? 'deleteGroupHint' : owner ? 'archiveHint' : 'deleteLinkHint'
            ) + (draft.income && draft.kind === 'group' ? ' ' + t('recalculateIncome') : '')
          }
          confirmLabel={owner && draft.kind !== 'group' ? t('archiveEntry') : finance('delete')}
          cancelLabel={t('cancel')}
          variant="destructive"
          onConfirm={deleteEntry}
        />
      )}
    </section>
  )
}
