import { useId, useRef } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { PencilIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'
import { Sheet, SheetContent, SheetFooter, SheetTitle } from '@/shared/ui/sheet'
import { Timestamp } from '@/shared/ui/timestamp'

import { moscowInstant } from './journal-api'
import { JournalFiles } from './journal-files'
import { type Account, money, type Operation, type Trip } from './model'
import { OperationTagBadges } from './operation-tag-badges'

export function OperationDetails({
  row,
  open,
  mobile,
  close,
  afterClose,
  edit,
  account,
  trip,
  attachmentOwner,
  filterTag,
}: {
  row?: Operation
  open: boolean
  mobile: boolean
  close: () => void
  afterClose: () => void
  edit: (row: Operation) => void
  account?: Account
  trip?: Trip
  attachmentOwner?: QueryOwner
  filterTag?: (id: string) => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const editAfterClose = useRef(false)
  const summaryId = useId()
  const Title = mobile ? DrawerTitle : SheetTitle

  function onOpenChangeComplete(next: boolean) {
    if (next) return
    const shouldEdit = editAfterClose.current
    editAfterClose.current = false
    afterClose()
    if (shouldEdit && row) edit(row)
  }

  const rootProps = {
    open,
    onOpenChange: (next: boolean) => {
      if (!next) close()
    },
    onOpenChangeComplete,
  }
  const title =
    row && (row.merchant?.value || row.description || row.category?.value || t(row.kind))
  const hasFiles =
    row && (row.files.length > 0 || row.storedFiles?.length || row.receiptLinks?.length)
  const category = row?.category?.value.trim()
  const description = row?.description?.trim()
  const note = row?.note?.trim()
  const showDescription = Boolean(description && description !== title)
  const details = [
    { label: t('sources.from'), value: row?.source?.name },
    { label: t('category'), value: category },
    { label: t('account'), value: account?.name },
    { label: t('trip'), value: trip?.name },
    { label: t('description'), value: showDescription ? description : undefined },
    { label: t('note'), value: note },
  ].filter(({ value }) => value)
  function openEditor() {
    editAfterClose.current = true
    close()
  }

  const detailRow =
    'grid min-h-11 grid-cols-[7rem_minmax(0,1fr)] content-center items-baseline gap-3 py-2'
  const content = row && (
    <div className="grid content-start gap-4">
      <header className="space-y-3">
        <Title className="pe-12 text-lg leading-tight font-semibold wrap-anywhere">{title}</Title>
        <div id={summaryId} className="space-y-1">
          <div
            className={
              row.kind === 'income'
                ? 'text-2xl font-semibold text-success'
                : 'text-2xl font-semibold'
            }
          >
            {row.kind === 'income' ? '+' : '-'}
            {money(row.amount, locale)}
          </div>
          <div className="text-sm text-muted-foreground">
            <Timestamp
              value={row.instant ?? moscowInstant(row.at)}
              timeZone="Europe/Moscow"
              variant="inline"
            />
          </div>
        </div>
      </header>
      {(details.length > 0 || Boolean(row.tags?.length)) && (
        <dl className="divide-y border-t text-sm">
          {details.map(({ label, value }) => (
            <div key={label} className={detailRow}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 whitespace-pre-wrap wrap-anywhere">{value}</dd>
            </div>
          ))}
          {Boolean(row.tags?.length) && (
            <div className={detailRow}>
              <dt className="self-center text-muted-foreground">{t('tags.label')}</dt>
              <dd className="min-w-0">
                <OperationTagBadges
                  tags={row.tags ?? []}
                  filterTag={
                    filterTag &&
                    ((id) => {
                      close()
                      filterTag(id)
                    })
                  }
                />
              </dd>
            </div>
          )}
        </dl>
      )}
      {Boolean(hasFiles) && (
        <section className="space-y-2 border-t pt-4">
          <h3 className="text-sm font-medium">{t('files')}</h3>
          <JournalFiles row={row} attachmentOwner={attachmentOwner} />
        </section>
      )}
      {mobile && (
        <div>
          <Button type="button" variant="outline" className="min-h-12 w-full" onClick={openEditor}>
            <PencilIcon aria-hidden="true" />
            {t('editWholeOperation')}
          </Button>
        </div>
      )}
    </div>
  )

  return mobile ? (
    <Drawer {...rootProps} swipeDirection="down">
      <DrawerContent closeLabel={t('close')}>{content}</DrawerContent>
    </Drawer>
  ) : (
    <Sheet {...rootProps}>
      <SheetContent
        closeLabel={t('close')}
        aria-describedby={summaryId}
        overlayClassName="bg-black/5 supports-backdrop-filter:backdrop-blur-none"
        className="sm:max-w-md gap-0 duration-300 ease-out motion-reduce:transition-none"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{content}</div>
        <SheetFooter className="shrink-0 flex-row justify-end bg-popover px-6 py-4">
          <Button type="button" onClick={openEditor}>
            <PencilIcon aria-hidden="true" />
            {t('editWholeOperation')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
