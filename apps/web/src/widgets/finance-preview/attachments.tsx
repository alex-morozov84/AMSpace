import { useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { FileTextIcon, ImageIcon, XIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'

import type { Attachment } from './model'

function FileCard({ file, remove }: { file: Attachment; remove: () => void }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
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
  const summary = (
    <>
      <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
        {image && !failed ? (
          <Image
            src={file.url}
            alt=""
            width={56}
            height={56}
            unoptimized
            className="size-full object-contain"
            onError={() => setFailed(true)}
          />
        ) : image ? (
          <ImageIcon aria-hidden="true" />
        ) : (
          <FileTextIcon aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block break-words font-medium">{file.name}</span>
        <span className="block text-xs text-muted-foreground">{details}</span>
      </span>
    </>
  )
  const cardAction =
    'flex min-w-0 flex-1 items-center gap-2 rounded-md text-start text-sm focus-visible:outline-2 focus-visible:outline-ring'
  return (
    <li className="flex min-w-0 items-center gap-1 rounded-lg border border-line-soft bg-muted/40 p-2">
      {image && !failed ? (
        <button
          type="button"
          className={cardAction}
          aria-label={t('previewFile', { name: file.name }) + ' ' + details}
          onClick={() => setOpen(true)}
        >
          {summary}
        </button>
      ) : (
        <a
          className={cardAction}
          href={file.url}
          target="_blank"
          rel="noreferrer"
          download={pdf ? undefined : file.name}
        >
          {summary}
        </a>
      )}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="max-sm:size-11"
        aria-label={t('removeFile', { name: file.name })}
        onClick={remove}
      >
        <XIcon aria-hidden="true" />
      </Button>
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
