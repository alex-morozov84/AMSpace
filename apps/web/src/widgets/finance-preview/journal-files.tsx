import { useEffect, useEffectEvent } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import type { FinanceAttachmentInfo } from '@amcore/shared'
import { FileImageIcon, FileTextIcon, LinkIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'

import type { Operation } from './model'
import { StoredAttachmentViewer } from './stored-attachment-card'
import { usePrivateAttachmentUrl } from './use-private-attachment-url'

export function JournalFiles({
  row,
  attachmentOwner,
  showLabels = false,
}: {
  row: Operation
  attachmentOwner?: QueryOwner
  showLabels?: boolean
}) {
  const t = useTranslations('financePreview')
  const links = row.receiptLinks ?? []
  const stored = attachmentOwner ? (row.storedFiles ?? []) : []
  const totalFiles = row.files.length + stored.length
  const buttonClass = showLabels
    ? 'h-auto min-h-11 max-w-full py-2 text-start whitespace-normal'
    : 'max-md:min-h-11 max-md:min-w-11'
  if (!totalFiles && !links.length) return '-'

  return (
    <TooltipProvider delay={350}>
      <div className="flex flex-wrap gap-1">
        {row.files.map((file, index) => {
          const Icon = file.type?.startsWith('image/') ? FileImageIcon : FileTextIcon
          const label = t('previewFile', { name: file.name })
          return (
            <Button
              key={file.url}
              nativeButton={false}
              role="link"
              variant="outline"
              size="sm"
              className={buttonClass}
              render={<a href={file.url} target="_blank" rel="noreferrer" />}
              aria-label={label}
              title={file.name}
            >
              <Icon aria-hidden="true" />
              {showLabels && <span className="min-w-0 wrap-anywhere">{label}</span>}
              {!showLabels && totalFiles > 1 && <span aria-hidden="true">{index + 1}</span>}
            </Button>
          )
        })}
        {attachmentOwner &&
          stored.map((file, index) => {
            const Icon = file.contentType.startsWith('image/') ? FileImageIcon : FileTextIcon
            const label = t('previewFile', { name: file.name })
            return (
              <Tooltip key={file.id}>
                <StoredAttachmentViewer
                  file={file}
                  files={stored}
                  owner={attachmentOwner}
                  operationId={row.id}
                  trigger={
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          size="sm"
                          className={buttonClass}
                          variant="outline"
                          aria-label={label}
                        >
                          <Icon aria-hidden="true" />
                          {showLabels && <span className="min-w-0 wrap-anywhere">{label}</span>}
                          {!showLabels && totalFiles > 1 && (
                            <span aria-hidden="true">{row.files.length + index + 1}</span>
                          )}
                        </Button>
                      }
                    />
                  }
                />
                <TooltipContent className="grid gap-2 border bg-popover p-2 text-popover-foreground shadow-md [&>[data-side]]:hidden">
                  {file.contentType.startsWith('image/') && (
                    <FileHoverImage owner={attachmentOwner} operationId={row.id} file={file} />
                  )}
                  <span className="max-w-56 truncate">{file.name}</span>
                </TooltipContent>
              </Tooltip>
            )
          })}
        {links.map((url, index) => {
          const destination = new URL(url)
          const label = t('openReceiptLink', { number: index + 1 })
          return (
            <Tooltip key={index}>
              <TooltipTrigger
                render={
                  <Button
                    nativeButton={false}
                    role="link"
                    variant="outline"
                    size="sm"
                    className={buttonClass}
                    render={
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                      />
                    }
                    aria-label={label}
                  >
                    <LinkIcon aria-hidden="true" />
                    {showLabels && <span className="min-w-0 wrap-anywhere">{label}</span>}
                    {!showLabels && links.length > 1 && <span aria-hidden="true">{index + 1}</span>}
                  </Button>
                }
              />
              <TooltipContent className="grid gap-0.5 border bg-popover text-popover-foreground shadow-md [&>[data-side]]:hidden">
                <span className="font-semibold">{destination.host}</span>
                <span className="max-w-64 truncate">{destination.pathname}</span>
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </TooltipProvider>
  )
}

function FileHoverImage({
  owner,
  operationId,
  file,
}: {
  owner: QueryOwner
  operationId: string
  file: FinanceAttachmentInfo
}) {
  const resource = usePrivateAttachmentUrl(owner, operationId, file.id, 'small')
  const load = useEffectEvent(() => resource.load())
  useEffect(() => {
    load()
  }, [file.id])
  if (!resource.url)
    return <FileImageIcon aria-hidden="true" className="size-6 text-muted-foreground" />

  return (
    <Image
      src={resource.url}
      alt=""
      width={256}
      height={256}
      unoptimized
      className="block h-auto max-h-56 w-auto max-w-56 rounded-sm"
    />
  )
}
