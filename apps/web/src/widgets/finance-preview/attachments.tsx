import { useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { FileTextIcon, ImageIcon, XIcon } from 'lucide-react'

import {
  Attachment as AttachmentCard,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from '@/shared/ui/attachment'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'

import type { Attachment } from './model'
import { useCloseRequest } from './use-close-request'

function FileCard({ file, remove }: { file: Attachment; remove: () => void }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  useCloseRequest(open && 'draft-photo', () => setOpen(false))
  const image = file.type?.startsWith('image/')
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toUpperCase()
  const label = pdf ? 'PDF' : extension || t('files')
  const details =
    file.size === undefined
      ? label
      : t('attachmentDetails', {
          type: label,
          size: new Intl.NumberFormat(locale, {
            style: 'unit',
            unit: 'kilobyte',
            maximumFractionDigits: 1,
          }).format(file.size / 1000),
        })
  const previewLabel = t('previewFile', { name: file.name })
  return (
    <li>
      <AttachmentCard className="w-full flex-nowrap">
        <AttachmentMedia variant={image && !failed ? 'image' : 'icon'}>
          {image && !failed ? (
            <Image
              src={file.url}
              alt=""
              width={40}
              height={40}
              unoptimized
              onError={() => setFailed(true)}
            />
          ) : image ? (
            <ImageIcon aria-hidden="true" />
          ) : (
            <FileTextIcon aria-hidden="true" />
          )}
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle title={file.name}>{file.name}</AttachmentTitle>
          <AttachmentDescription>{details}</AttachmentDescription>
        </AttachmentContent>
        {image && !failed ? (
          <AttachmentTrigger aria-label={previewLabel} onClick={() => setOpen(true)} />
        ) : (
          <AttachmentTrigger
            aria-label={t(pdf ? 'previewFile' : 'downloadNamedFile', { name: file.name })}
            render={
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                download={pdf ? undefined : file.name}
              />
            }
          />
        )}
        <AttachmentActions>
          <AttachmentAction
            type="button"
            className="size-11"
            aria-label={t('removeFile', { name: file.name })}
            onClick={remove}
          >
            <XIcon aria-hidden="true" />
          </AttachmentAction>
        </AttachmentActions>
      </AttachmentCard>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent
            backdrop={{ forceRender: true, className: 'bg-black/40' }}
            closeLabel={t('close')}
            className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-auto sm:max-w-2xl"
          >
            <DialogHeader className="min-w-0 pe-8">
              <DialogTitle className="truncate" title={file.name}>
                {file.name}
              </DialogTitle>
              <DialogDescription>{details}</DialogDescription>
            </DialogHeader>
            <Image
              src={file.url}
              alt={file.name}
              width={640}
              height={800}
              unoptimized
              className="mx-auto max-h-[65dvh] w-auto max-w-full object-contain"
            />
            <a
              href={file.url}
              download={file.name}
              className="justify-self-start text-sm font-medium underline"
            >
              {t('downloadAttachment')}
            </a>
          </DialogContent>
        </Dialog>
      )}
    </li>
  )
}

export function Attachments({
  files,
  remove,
}: {
  files: Attachment[]
  remove: (file: Attachment) => void
}) {
  if (!files.length) return null
  return (
    <ul className="space-y-2">
      {files.map((file) => (
        <FileCard key={file.url} file={file} remove={() => remove(file)} />
      ))}
    </ul>
  )
}
