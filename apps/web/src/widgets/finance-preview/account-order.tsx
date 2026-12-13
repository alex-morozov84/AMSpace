import { type PointerEvent, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { AccountDirectory } from '@amcore/shared'
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog'

import { ungroupedName } from './account-labels'
import { ChangeError, type ChangeProps } from './directory-change'

export function blocks(data: AccountDirectory, ungrouped: string) {
  const groups: { id: string | null; name: string }[] = [...data.groups]
  groups.splice(data.ungroupedAt, 0, { id: null, name: ungroupedName(data, ungrouped) })
  return groups.map((group) => ({
    ...group,
    items: data.accounts.filter((item) => !item.archived && item.groupId === group.id),
  }))
}

function move<T>(rows: T[], from: number, to: number) {
  const next = [...rows]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

function SortList<T extends { id: string | null; name: string }>({
  items,
  change,
}: {
  items: T[]
  change: (next: T[]) => void
}) {
  const t = useTranslations('financePreview.directory')
  const [target, setTarget] = useState<number>()
  function destination(event: PointerEvent<HTMLButtonElement>) {
    const list = event.currentTarget.closest('ol')
    if (!list) return
    const index = Array.from(list.children).findIndex((child) => {
      const rect = child.getBoundingClientRect()
      return event.clientY >= rect.top && event.clientY <= rect.bottom
    })
    if (index >= 0) return index
  }
  return (
    <ol className="divide-y">
      {items.map((item, index) => (
        <li
          key={item.id ?? 'none'}
          className={target === index ? 'flex items-center bg-muted' : 'flex items-center'}
        >
          <Button
            className="size-11 touch-none cursor-grab"
            size="icon"
            type="button"
            variant="ghost"
            aria-label={t('sort') + ' / ' + item.name}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              setTarget(index)
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                setTarget(destination(event))
            }}
            onPointerUp={(event) => {
              const to = destination(event)
              setTarget(undefined)
              if (to !== undefined && to !== index) change(move(items, index, to))
            }}
            onPointerCancel={() => setTarget(undefined)}
            onKeyDown={(event) => {
              const to = index + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0)
              if (to !== index && items[to]) {
                event.preventDefault()
                change(move(items, index, to))
              }
            }}
          >
            <GripVerticalIcon aria-hidden="true" />
          </Button>
          <span className="min-w-0 flex-1 text-sm break-words">{item.name}</span>
          {([-1, 1] as const).map((offset) => (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              key={offset}
              type="button"
              disabled={!items[index + offset]}
              aria-label={t(offset === 1 ? 'down' : 'up') + ' / ' + item.name}
              onClick={() => change(move(items, index, index + offset))}
            >
              {offset === 1 ? (
                <ArrowDownIcon aria-hidden="true" />
              ) : (
                <ArrowUpIcon aria-hidden="true" />
              )}
            </Button>
          ))}
        </li>
      ))}
    </ol>
  )
}

export function AccountOrder({
  data,
  save,
  close,
  busy,
  error,
}: ChangeProps & { data: AccountDirectory }) {
  const t = useTranslations('financePreview')
  const initial = blocks(data, t('noAccountGroup'))
  const [rows, setRows] = useState(initial)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent closeLabel={t('close')} className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <DialogTitle>{t('directory.sort')}</DialogTitle>
        <p className="text-sm text-muted-foreground">{t('directory.sortHint')}</p>
        <fieldset disabled={busy} className="min-h-0 min-w-0 space-y-4 overflow-y-auto p-1">
          {rows.length > 1 && <SortList items={rows} change={setRows} />}
          {rows.map(
            (row, index) =>
              row.items.length > 1 && (
                <div key={row.id ?? 'none'}>
                  <h3 className="font-semibold break-words">{row.name}</h3>
                  <SortList
                    items={row.items}
                    change={(items) =>
                      setRows(rows.map((other, i) => (i === index ? { ...row, items } : other)))
                    }
                  />
                </div>
              )
          )}
        </fieldset>
        <ChangeError error={error} />
        <DialogFooter>
          <Button
            disabled={busy || JSON.stringify(initial) === JSON.stringify(rows)}
            onClick={() =>
              save({
                groups: rows.map((row) => row.id),
                accounts: rows.flatMap((row) => row.items.map((item) => item.id)),
              })
            }
          >
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
