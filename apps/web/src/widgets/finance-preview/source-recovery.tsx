import { useState } from 'react'
import { useTranslations } from 'next-intl'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog'

import type { Operation } from './model'
import { SourcePicker } from './source-picker'

export function SourceRecovery({
  owner,
  operation,
  resolve,
  disabled,
}: {
  owner: QueryOwner
  operation: Pick<Operation, 'id' | 'source' | 'at'>
  resolve: (id: string, source: Operation['source']) => Promise<void>
  disabled: boolean
}) {
  const t = useTranslations('financePreview.sources')
  const c = useTranslations('financePreview.catalogPrototype')
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<Operation['source']>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  async function save() {
    setSaving(true)
    setError(false)
    try {
      await resolve(operation.id, choice)
      setOpen(false)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }
  const message = t('conflict', {
    name: operation.source?.name ?? '',
    date: operation.at.split('T')[0] ?? operation.at,
  })
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
      <p role="status" className="text-sm wrap-anywhere">
        {message}
      </p>
      <Button variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
        {t('resolve')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent closeLabel={c('close')}>
          <DialogTitle>{t('resolve')}</DialogTitle>
          <p className="text-sm wrap-anywhere">{message}</p>
          <SourcePicker owner={owner} value={choice} change={setChoice} />
          {error && <p role="alert">{t('retry')}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {c('cancel')}
            </Button>
            <Button disabled={saving || disabled} onClick={() => void save()}>
              {t(choice ? 'sync' : 'without')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
