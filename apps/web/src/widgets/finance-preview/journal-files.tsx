import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { FileImageIcon, FileTextIcon, LinkIcon } from 'lucide-react'

import { Button, buttonVariants } from '@/shared/ui/button'

import type { Operation } from './model'

export function JournalFiles({
  row,
  openStoredFile,
}: {
  row: Operation
  openStoredFile?: (row: Operation, attachment: FinanceAttachmentInfo) => void
}) {
  const t = useTranslations('financePreview')
  const links = row.receiptLinks ?? []
  const stored = openStoredFile ? (row.storedFiles ?? []) : []
  const totalFiles = row.files.length + stored.length
  if (!totalFiles && !links.length) return '-'

  return (
    <div className="flex flex-wrap gap-1">
      {row.files.map((file, index) => {
        const Icon = file.type?.startsWith('image/') ? FileImageIcon : FileTextIcon
        return (
          <a
            key={file.url}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
            href={file.url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('previewFile', { name: file.name })}
            title={file.name}
          >
            <Icon aria-hidden="true" />
            {totalFiles > 1 && <span aria-hidden="true">{index + 1}</span>}
          </a>
        )
      })}
      {stored.map((file, index) => {
        const Icon = file.contentType.startsWith('image/') ? FileImageIcon : FileTextIcon
        return (
          <Button
            key={file.id}
            type="button"
            size="sm"
            variant="outline"
            aria-label={file.name}
            title={file.name}
            onClick={() => openStoredFile?.(row, file)}
          >
            <Icon aria-hidden="true" />
            {totalFiles > 1 && <span aria-hidden="true">{row.files.length + index + 1}</span>}
          </Button>
        )
      })}
      {links.map((url, index) => {
        const label = t('openReceiptLink', { number: index + 1 })
        return (
          <a
            key={index}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            aria-label={label}
            title={label}
          >
            <LinkIcon aria-hidden="true" />
            {links.length > 1 && <span aria-hidden="true">{index + 1}</span>}
          </a>
        )
      })}
    </div>
  )
}
