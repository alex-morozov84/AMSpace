import { useContext, useRef, useState } from 'react'
import { type CoinArchiveView, type CoinFields, type CoinImage } from '@amcore/shared'

import { LocalPhotos } from './photo-image'
import type { ArchiveActions } from './use-archive'

import 'client-only'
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

export function useCapture(
  draft: Draft,
  api: ArchiveActions,
  used: CoinImage[],
  preferredSide?: 'front' | 'back'
) {
  const [saved] = useState(draft.selection)
  const previous = saved?.revision ?? null
  const original = saved?.original ?? null
  const [position, setPosition] = useState(saved?.position ?? '')
  const [roles, setRoles] = useState<Record<string, Role | 'skip'>>(() =>
    Object.fromEntries(saved?.choices.map((f) => [f.id, f.role]) ?? [])
  )
  const [sending, setSending] = useState(false)
  const [failures, setFailures] = useState<string[]>([])
  const command = useRef({ key: '', id: '' })
  const local = useContext(LocalPhotos)
  const [pending, setPending] = useState<string>()
  const ready = draft.photos.filter((p) => p.state === 'ready')

  const sideOrder =
    preferredSide === 'back' ? (['back', 'front'] as const) : (['front', 'back'] as const)
  const missing = sideOrder.filter(
    (role) => !used.some((f) => f.role === role) && !Object.values(roles).includes(role)
  )
  const files = ready.flatMap((f) => {
    const role = roles[f.id] ?? (draft.kind === 'place' ? 'detail' : (missing.shift() ?? 'detail'))
    return role === 'skip' ? [] : [{ id: f.id, role }]
  })
  async function send(selected: File[], invalid: File[]) {
    if (!api.current()) return
    setSending(true)
    const rejected = invalid.map((file) => file.name)
    try {
      for (const file of selected) {
        if (!api.current()) return
        let id: string | undefined
        try {
          id = await fileId(draft.id, file)
          if (!api.current()) return
          local.set(id, file)
          setPending(id)
          if (await api.upload(draft, id, file)) continue
        } catch {
          // A file read failure must not discard the rest of the selection.
        } finally {
          setPending(undefined)
        }
        if (id) local.delete(id)
        rejected.push(file.name)
      }
    } finally {
      setSending(false)
      setFailures(rejected)
    }
  }

  const expected = draft.photos.map((f) => ({
    id: f.id,
    state: f.state === 'pending' ? ('pending' as const) : ('ready' as const),
  }))
  async function finish(placeId: string | null, details: CoinFields) {
    const extra = draft.kind === 'new' ? { placeId, details } : {}
    const key = JSON.stringify({ files, original, position, ...extra })
    if (key !== command.current.key) command.current = { key, id: crypto.randomUUID() }
    if (
      !(await api.change({
        action: 'finish',
        expected,
        previous,
        id: draft.id,
        command: command.current.id,
        files,
        original,
        position,
        ...extra,
      }))
    )
      return false
    for (const f of ready) if (!files.some((chosen) => chosen.id === f.id)) local.delete(f.id)
    return true
  }
  async function pause(placeId: string | null, details: CoinFields) {
    const choices = ready.map((f) => ({
      id: f.id,
      role: files.find((c) => c.id === f.id)?.role ?? ('skip' as const),
    }))
    return api.change({
      action: 'pause',
      id: draft.id,
      previous,
      selection: { choices, original, position, placeId, details, revision: crypto.randomUUID() },
    })
  }
  async function discard() {
    if (!(await api.change({ action: 'discard', id: draft.id, previous, expected }))) return false
    for (const f of draft.photos) local.delete(f.id)
    return true
  }
  return {
    send,
    position,
    setPosition,
    roles,
    setRoles,
    sending,
    failures,
    pending,
    ready,
    files,
    finish,
    discard,
    pause,
  }
}
