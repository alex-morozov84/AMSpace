import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeReceiptLinkSchema } from '@amcore/shared'
import { LinkIcon, XIcon } from 'lucide-react'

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
  const inputRef = useRef<HTMLInputElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  useEffect(() => {
    if (expanded) inputRef.current?.focus()
    else if (returnFocus.current) {
      triggerRef.current?.focus()
      returnFocus.current = false
    }
  }, [expanded])

  function collapse() {
    changeDraft('')
    setInvalid(false)
    returnFocus.current = true
    setExpanded(false)
  }
  const full = links.length >= 10
  function add() {
    const result = financeReceiptLinkSchema.safeParse(draft)
    setInvalid(!result.success)
    if (!result.success || full) return
    if (!links.includes(result.data)) change([...links, result.data])
    collapse()
  }
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">{t('receiptLinks')}</legend>
      {links.length > 0 && (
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
                className="max-sm:size-11"
                aria-label={t('removeReceiptLink', { number: index + 1 })}
                onClick={() => change(links.filter((_, position) => position !== index))}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="text-sm text-muted-foreground">{t('receiptLinkLimit')}</p>
      ) : expanded ? (
        <div id={id + '-fields'} className="space-y-2">
          <Label htmlFor={id} className="sr-only">
            {t('receiptLink')}
          </Label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
            <Input
              id={id}
              ref={inputRef}
              type="text"
              inputMode="url"
              placeholder="https://"
              maxLength={4096}
              className="h-11 min-w-0 sm:h-9"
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
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              aria-label={t('addReceiptLink')}
              disabled={!draft.trim()}
              onClick={add}
            >
              {t('add')}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-11 sm:size-9"
              aria-label={t('cancel')}
              title={t('cancel')}
              onClick={collapse}
            >
              <XIcon aria-hidden="true" />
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
      ) : (
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          className="h-11 sm:h-9"
          aria-expanded={false}
          onClick={() => setExpanded(true)}
        >
          <LinkIcon aria-hidden="true" />
          {t('showReceiptLink')}
        </Button>
      )}
    </fieldset>
  )
}
