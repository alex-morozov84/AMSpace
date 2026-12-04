import { useId, useRef } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { PencilIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'
import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet'
import { Timestamp } from '@/shared/ui/timestamp'

import { moscowInstant } from './journal-api'
import { JournalFiles } from './journal-files'
import { type Account, money, type Operation, type Trip } from './model'
import { useCloseRequest } from './use-close-request'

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
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const editAfterClose = useRef(false)
  const summaryId = useId()
  const Title = mobile ? DrawerTitle : SheetTitle
  useCloseRequest(open && 'operation-details', close)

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
  const hasDetails = Boolean(category || account || trip || showDescription || note || hasFiles)
  const content = row && (
    <>
      <header className="space-y-2 pe-12 md:pe-9">
        <Title className="text-lg leading-tight font-semibold break-words">{title}</Title>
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
      {hasDetails && (
        <dl className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
          {category && (
            <div>
              <dt className="text-muted-foreground">{t('category')}</dt>
              <dd className="break-words">{category}</dd>
            </div>
          )}
          {account && (
            <div>
              <dt className="text-muted-foreground">{t('account')}</dt>
              <dd className="break-words">{account.name}</dd>
            </div>
          )}
          {trip && (
            <div>
              <dt className="text-muted-foreground">{t('trip')}</dt>
              <dd className="break-words">{trip.name}</dd>
            </div>
          )}
          {showDescription && (
            <div className="col-span-2">
              <dt className="text-muted-foreground">{t('description')}</dt>
              <dd className="whitespace-pre-wrap break-words">{row.description}</dd>
            </div>
          )}
          {note && (
            <div className="col-span-2">
              <dt className="text-muted-foreground">{t('note')}</dt>
              <dd className="whitespace-pre-wrap break-words">{row.note}</dd>
            </div>
          )}
          {Boolean(hasFiles) && (
            <div className="col-span-2 space-y-2">
              <dt className="text-muted-foreground">{t('files')}</dt>
              <dd>
                <JournalFiles row={row} attachmentOwner={attachmentOwner} />
              </dd>
            </div>
          )}
        </dl>
      )}
      <div className="border-t pt-4">
        <Button
          type="button"
          variant="outline"
          className="w-full max-md:min-h-12 md:w-auto"
          onClick={() => {
            editAfterClose.current = true
            close()
          }}
        >
          <PencilIcon aria-hidden="true" />
          {t('editOperation')}
        </Button>
      </div>
    </>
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
        className="sm:max-w-md gap-5 overflow-y-auto p-6 duration-300 ease-out motion-reduce:transition-none"
      >
        {content}
      </SheetContent>
    </Sheet>
  )
}
