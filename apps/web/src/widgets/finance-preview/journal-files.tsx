import { useTranslations } from 'next-intl'
import { FileImageIcon, FileTextIcon, LinkIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'

import type { Operation } from './model'
import { StoredAttachmentViewer } from './stored-attachment-card'

export function JournalFiles({
  row,
  attachmentOwner,
}: {
  row: Operation
  attachmentOwner?: QueryOwner
}) {
  const t = useTranslations('financePreview')
  const links = row.receiptLinks ?? []
  const stored = attachmentOwner ? (row.storedFiles ?? []) : []
  const totalFiles = row.files.length + stored.length
  if (!totalFiles && !links.length) return '-'

  return (
    <div className="flex flex-wrap gap-1">
      {row.files.map((file, index) => {
        const Icon = file.type?.startsWith('image/') ? FileImageIcon : FileTextIcon
        return (
          <Button
            key={file.url}
            nativeButton={false}
            role="link"
            variant="outline"
            size="sm"
            render={<a href={file.url} target="_blank" rel="noreferrer" />}
            aria-label={t('previewFile', { name: file.name })}
            title={file.name}
          >
            <Icon aria-hidden="true" />
            {totalFiles > 1 && <span aria-hidden="true">{index + 1}</span>}
          </Button>
        )
      })}
      {attachmentOwner &&
        stored.map((file, index) => {
          const Icon = file.contentType.startsWith('image/') ? FileImageIcon : FileTextIcon
          return (
            <StoredAttachmentViewer
              key={file.id}
              file={file}
              files={stored}
              owner={attachmentOwner}
              operationId={row.id}
              trigger={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={t('previewFile', { name: file.name })}
                  title={file.name}
                >
                  <Icon aria-hidden="true" />
                  {totalFiles > 1 && <span aria-hidden="true">{row.files.length + index + 1}</span>}
                </Button>
              }
            />
          )
        })}
      {links.map((url, index) => {
        const label = t('openReceiptLink', { number: index + 1 })
        return (
          <Button
            key={index}
            nativeButton={false}
            role="link"
            variant="outline"
            size="sm"
            render={
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
              />
            }
            aria-label={label}
            title={label}
          >
            <LinkIcon aria-hidden="true" />
            {links.length > 1 && <span aria-hidden="true">{index + 1}</span>}
          </Button>
        )
      })}
    </div>
  )
}
