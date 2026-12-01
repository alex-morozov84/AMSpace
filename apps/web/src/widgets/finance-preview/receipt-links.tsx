import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeReceiptLinkSchema } from '@amcore/shared'
import { LinkIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

type Props = {
  links: string[]
  change: (links: string[]) => void
  draft: string
  changeDraft: (value: string) => void
}

export function ReceiptLinksEditor({ links, change, draft, changeDraft }: Props) {
  const t = useTranslations('financePreview')
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const full = links.length >= 10
  function add() {
    const result = financeReceiptLinkSchema.safeParse(draft)
    setInvalid(!result.success)
    if (!result.success || full) return
    if (!links.includes(result.data)) change([...links, result.data])
    changeDraft('')
    setExpanded(false)
  }
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium max-sm:sr-only">{t('receiptLinks')}</legend>
      <ul className="space-y-2">
        {links.map((url, index) => (
          <li key={index} className="flex items-center justify-between gap-2">
            <a
              className="min-w-0 truncate underline"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            >
              {t('openReceiptLink', { number: index + 1 })} · {new URL(url).hostname}
            </a>
            <Button
              type="button"
              variant="outline"
              aria-label={t('removeReceiptLink', { number: index + 1 })}
              onClick={() => change(links.filter((_, position) => position !== index))}
            >
              ×
            </Button>
          </li>
        ))}
      </ul>
      {full ? (
        <p className="text-sm text-muted-foreground">{t('receiptLinkLimit')}</p>
      ) : (
        <>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 sm:hidden"
            aria-expanded={expanded}
            aria-controls={id + '-fields'}
            onClick={() => {
              if (expanded) {
                changeDraft('')
                setInvalid(false)
              }
              setExpanded(!expanded)
            }}
          >
            <LinkIcon aria-hidden="true" />
            {t(expanded ? 'cancel' : 'showReceiptLink')}
          </Button>
          <div id={id + '-fields'} className={expanded ? 'space-y-2' : 'hidden space-y-2 sm:block'}>
            <Label htmlFor={id}>{t('receiptLink')}</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id={id}
                type="text"
                inputMode="url"
                maxLength={4096}
                className="min-w-0 flex-1"
                value={draft}
                aria-invalid={invalid}
                aria-describedby={id + '-hint'}
                onChange={(event) => {
                  changeDraft(event.target.value)
                  setInvalid(false)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    add()
                  }
                }}
              />
              <Button type="button" variant="outline" disabled={!draft.trim()} onClick={add}>
                {t('addReceiptLink')}
              </Button>
            </div>
            <p
              id={id + '-hint'}
              role={invalid ? 'alert' : undefined}
              className={invalid ? 'text-sm text-danger' : 'text-sm text-muted-foreground'}
            >
              {invalid ? t('invalidReceiptLink') : draft.trim() ? t('finishReceiptLink') : ''}
            </p>
          </div>
        </>
      )}
    </fieldset>
  )
}
