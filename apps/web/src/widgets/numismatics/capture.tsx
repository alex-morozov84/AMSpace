import { useContext, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { COIN_MAX_BYTES, COIN_MIMES, type CoinArchiveView, type CoinImage } from '@amcore/shared'

import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Input } from '@/shared/ui/input'

import { Choice, Membership } from './controls'
import { LocalPhotos, Photo } from './photos'
import type { ArchiveActions } from './use-archive'

type Draft = CoinArchiveView['drafts'][number]
type Role = NonNullable<CoinImage['role']>
// A reselected file resumes its slot, even after the browser was closed.
// The same image on another coin has a different identity.
async function fileId(batch: string, file: File) {
  const bytes = await new Blob([batch, file]).arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '8' + hex.slice(13, 16),
    'a' + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-')
}

export function Capture({
  draft,
  api,
  done,
  back,
}: {
  draft: Draft
  api: ArchiveActions
  done: () => void
  back: () => void
}) {
  const t = useTranslations('coins')
  const [confirm, ask] = useState(false)
  const [original, setOriginal] = useState<boolean | null>(null)
  const [position, setPosition] = useState('')
  const [roles, setRoles] = useState<Record<string, Role | 'skip'>>({})
  const [sending, setSending] = useState(false)
  const [failures, setFailures] = useState<string[]>([])
  const command = useRef({ key: '', id: '' })
  const guard = useRef(api.current)
  const local = useContext(LocalPhotos)
  const [pending, setPending] = useState<string>()
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const ready = draft.photos.filter((p) => p.state === 'ready')
  const files = ready.flatMap((f, i) => {
    const role =
      roles[f.id] ??
      (draft.kind === 'place'
        ? 'detail'
        : i === 0 && draft.kind === 'new'
          ? 'front'
          : i === 1 || draft.kind === 'append'
            ? 'back'
            : 'detail')
    return role === 'skip' ? [] : [{ id: f.id, role }]
  })
  async function send(input: HTMLInputElement) {
    const selected = Array.from(input.files ?? [])
    input.value = ''
    if (!selected.length || !guard.current()) return
    setSending(true)
    const rejected: string[] = []
    try {
      for (const file of selected) {
        if (!guard.current()) return
        if (!COIN_MIMES.some((m) => m === file.type) || file.size > COIN_MAX_BYTES) {
          rejected.push(file.name)
          continue
        }
        const id = await fileId(draft.id, file)
        if (!guard.current()) return
        local.set(id, file)
        setPending(id)
        if (!(await api.upload(draft, id, file))) {
          local.delete(id)
          rejected.push(file.name)
        }
        setPending(undefined)
      }
    } finally {
      setSending(false)
      setFailures(rejected)
    }
  }
  async function finish() {
    const key = JSON.stringify({ files, original, position })
    if (key !== command.current.key) command.current = { key, id: crypto.randomUUID() }
    if (
      await api.change({
        action: 'finish',
        id: draft.id,
        command: command.current.id,
        files,
        original,
        position,
      })
    ) {
      for (const f of ready) if (!files.some((chosen) => chosen.id === f.id)) local.delete(f.id)
      done()
    }
  }
  const field = {
    type: 'file',
    hidden: true,
    accept: 'image/*',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void send(e.currentTarget),
  }
  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">
        {t(draft.kind === 'place' ? 'overview' : draft.kind === 'append' ? 'append' : 'add')}
      </h1>
      <p className="text-sm text-muted-foreground">{t('formats')}</p>
      <div className="flex flex-wrap gap-2">
        <input {...field} ref={camera} capture="environment" />
        <input {...field} ref={gallery} multiple />
        <Button
          disabled={sending}
          onClick={() => {
            guard.current = api.current
            camera.current?.click()
          }}
        >
          {t('camera')}
        </Button>
        <Button
          variant="outline"
          disabled={sending}
          onClick={() => {
            guard.current = api.current
            gallery.current?.click()
          }}
        >
          {t('gallery')}
        </Button>
      </div>
      {sending && <p role="status">{t('sending')}</p>}
      {failures.length > 0 && (
        <p role="alert" className="break-words text-destructive">
          {t('failed', { names: failures.join(', ') })}
        </p>
      )}
      {draft.photos.some((p) => p.state === 'pending') && <p>{t('pending')}</p>}
      <div className="grid grid-cols-2 gap-3">
        {pending && !ready.some((f) => f.id === pending) && (
          <Photo
            key={pending}
            owner={api.owner}
            file={{ id: pending, role: null, state: 'pending', preview: false, createdAt: '' }}
          />
        )}
        {ready.map((f) => (
          <div key={f.id} className="space-y-2">
            <Photo file={f} owner={api.owner} small />
            <Choice
              label={t('role')}
              value={files.find((x) => x.id === f.id)?.role ?? 'skip'}
              options={(['front', 'back', 'edge', 'detail', 'skip'] as const).map((k) => [k, t(k)])}
              change={(v) => setRoles({ ...roles, [f.id]: v as Role | 'skip' })}
            />
          </div>
        ))}
      </div>
      {draft.kind === 'new' && (
        <>
          <p>{t('membership')}</p>
          <Membership value={original} change={setOriginal} />
          {draft.placeId && (
            <Input
              placeholder={t('position')}
              aria-label={t('position')}
              value={position}
              maxLength={120}
              onChange={(e) => setPosition(e.target.value)}
            />
          )}
        </>
      )}
      {files.length > 12 && <p role="alert">{t('limit')}</p>}
      <Button
        disabled={sending || !files.length || files.length > 12 || api.busy}
        onClick={() => void finish()}
      >
        {t('savePhotos', { count: files.length })}
      </Button>
      {draft.photos.length > 0 && (
        <Button variant="outline" disabled={sending || api.busy} onClick={() => ask(true)}>
          {t('discard')}
        </Button>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={ask}
        title={t('discardTitle')}
        description={t('discardHint')}
        variant="destructive"
        confirmLabel={t('discard')}
        cancelLabel={t('cancel')}
        onConfirm={async () => {
          if (await api.change({ action: 'discard', id: draft.id })) {
            for (const f of draft.photos) local.delete(f.id)
            back()
          }
        }}
      />
    </section>
  )
}
