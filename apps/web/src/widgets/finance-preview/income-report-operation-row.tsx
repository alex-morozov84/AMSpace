import { useLocale, useTranslations } from 'next-intl'
import { ChevronDownIcon, PaperclipIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'

import { exactMoney } from './exact-money'
import { JournalFiles } from './journal-files'
import { dateLabel, type Operation } from './model'

export function IncomeReportOperationRow({
  row,
  owner,
  active,
  toggle,
  receiptIcon,
}: {
  row: Operation
  owner: QueryOwner
  active: boolean
  toggle: () => void
  receiptIcon?: boolean
}) {
  const t = useTranslations('financePreview.incomeReport')
  const locale = useLocale()
  const id = 'income-operation-' + row.id
  const hasFiles = Boolean(row.storedFiles?.length || row.files.length)
  const hasLinks = Boolean(row.receiptLinks?.length)
  const title = row.source?.name ?? row.merchant?.value ?? row.description ?? t('unknownPayer')
  const date = dateLabel(row.at.slice(0, 10), locale)

  return (
    <li>
      <Button
        type="button"
        variant={active ? 'selection-soft' : 'ghost'}
        aria-expanded={active}
        aria-controls={id}
        onClick={toggle}
        className="h-auto min-h-14 w-full justify-start gap-2 rounded-none px-3 py-2 text-start whitespace-normal"
      >
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="wrap-anywhere">{title}</span>
          <span className="text-xs wrap-anywhere text-muted-foreground">
            {row.category ? t('operationContext', { date, project: row.category.value }) : date}
          </span>
          {hasFiles && !receiptIcon && (
            <span className="text-xs text-muted-foreground">{t('hasReceiptFile')}</span>
          )}
          {hasLinks && <span className="text-xs text-muted-foreground">{t('hasReceiptLink')}</span>}
        </span>
        <span className="min-w-0 max-w-1/2 shrink-0 text-end wrap-anywhere tabular-nums">
          {exactMoney(BigInt(row.amount), locale)}
        </span>
        {hasFiles && receiptIcon && (
          <span className="shrink-0 text-muted-foreground">
            <PaperclipIcon aria-hidden="true" />
            <span className="sr-only">{t('hasReceiptFile')}</span>
          </span>
        )}
        <ChevronDownIcon aria-hidden="true" className={active ? 'rotate-180' : undefined} />
      </Button>
      <div id={id} hidden={!active} className="space-y-2 px-3 pt-2 pb-3">
        {active && (
          <>
            {row.description && row.description !== title && (
              <p className="text-sm">{row.description}</p>
            )}
            {hasFiles || hasLinks ? (
              <>
                <p className="text-sm font-medium">{t('receipts')}</p>
                <JournalFiles row={row} attachmentOwner={owner} showLabels />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t('noReceipt')}</p>
            )}
          </>
        )}
      </div>
    </li>
  )
}
