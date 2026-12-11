import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { financeCatalogRenameImpactSchema } from '@amcore/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { toast } from '@/shared/ui/toast'

import { financeKey, sessionHeaders } from './journal-api'

export function ProjectRename({
  owner,
  from,
  renamed,
}: {
  owner: QueryOwner
  from: string
  renamed: (destination: string) => void
}) {
  const t = useTranslations('financePreview')
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(from)
  const options = { headers: sessionHeaders(owner) }
  const input = { group: 'income', from, to: name.trim() }
  const preview = useMutation({
    mutationFn: async () =>
      financeCatalogRenameImpactSchema.parse(
        await apiClient.post('/finance/catalog/rename/preview', input, options)
      ),
  })
  const apply = useMutation({
    mutationFn: async (expected: NonNullable<typeof preview.data>) =>
      financeCatalogRenameImpactSchema.parse(
        await apiClient.put('/finance/catalog/rename', { ...input, expected }, options)
      ),
    onMutate: () => captureQuerySession(client),
    onSuccess: ({ destination }, _input, session) => {
      if (!isCurrentQuerySession(client, session)) return
      void client.invalidateQueries({ queryKey: financeKey(owner) })
      setOpen(false)
      renamed(destination)
      toast.add({ type: 'success', title: t('catalogPrototype.entrySaved', { name: destination }) })
    },
    onError: () => preview.reset(),
  })
  const pending = preview.isPending || apply.isPending
  const impact = preview.data
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        setOpen(next)
        if (next) {
          setName(from)
          preview.reset()
          apply.reset()
        }
      }}
    >
      <DialogTrigger
        render={
          <Button type="button" variant="outline" className="justify-self-start max-sm:min-h-11" />
        }
      >
        {t('catalogRenameProject')}
      </DialogTrigger>
      <DialogContent closeLabel={t('close')}>
        <DialogTitle>{t('catalogRenameProject')}</DialogTitle>
        <DialogDescription className="sr-only">{from}</DialogDescription>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (pending || !input.to || input.to === from) return
            if (impact) apply.mutate(impact)
            else preview.mutate()
          }}
        >
          <Label className="grid gap-1">
            {t('catalogNewName', { name: from })}
            <Input
              value={name}
              maxLength={120}
              disabled={pending}
              onChange={(event) => {
                setName(event.target.value)
                preview.reset()
                apply.reset()
              }}
            />
          </Label>
          {impact && (
            <p role="status">
              {t(impact.merge ? 'catalogMergeImpact' : 'catalogRenameImpact', {
                operations: impact.operations,
                destination: impact.destination,
                from,
              })}
            </p>
          )}
          <ApiErrorAlert error={apply.error ?? preview.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={pending || !input.to || input.to === from}
              variant={impact?.merge ? 'destructive' : 'default'}
            >
              {t(
                impact
                  ? impact.merge
                    ? 'catalogMerge'
                    : 'catalogConfirmRename'
                  : 'catalogPreviewRename'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
