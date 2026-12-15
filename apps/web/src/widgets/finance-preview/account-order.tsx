import { type ReactNode, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { AccountDirectory } from '@amcore/shared'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { GripVerticalIcon } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

import { blocks } from './account-labels'
import { AccountSummary, latestFacts } from './account-summary'
import { ChangeError, type ChangeProps } from './directory-change'

type List = ReturnType<typeof blocks>
const groupKey = (id: string | null) => 'group-' + (id ?? 'none')
function move<T>(rows: T[], from: number, to: number) {
  const next = [...rows]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

function SortRow({
  id,
  index,
  name,
  list,
  count,
  busy,
  change,
  children,
  body,
}: {
  id: string
  index: number
  name: string
  list: string
  count: number
  busy: boolean
  change: (to: number) => void
  children: ReactNode
  body?: ReactNode
}) {
  const t = useTranslations('financePreview.directory')
  const { ref, handleRef, isDragSource } = useSortable({
    id,
    index,
    group: list,
    type: list,
    accept: list,
    disabled: busy || count < 2,
    // Use the layout position, not the animated card crossing the pointer.
    collisionDetector:
      list !== 'groups'
        ? undefined
        : ({ droppable, dragOperation }) => {
            const el = 'element' in droppable ? droppable.element : undefined
            if (!(el instanceof HTMLElement) || !(el.offsetParent instanceof HTMLElement))
              return null
            const top = el.offsetParent.getBoundingClientRect().top + el.offsetTop
            const y = dragOperation.position.current.y
            if (y < top || y > top + el.offsetHeight) return null
            return { id: droppable.id, priority: 1, type: 2, value: 1 }
          },
  })
  const group = list === 'groups'
  return (
    <div
      ref={ref}
      className={cn(
        'bg-card',
        group && 'overflow-hidden rounded-xl border shadow-sm',
        isDragSource && 'rounded-xl shadow-lg ring-2 ring-selection'
      )}
    >
      <div
        className={cn(
          'flex items-center pe-3 sm:pe-5',
          group ? 'min-h-12 bg-muted font-semibold' : 'min-h-16'
        )}
      >
        {count > 1 ? (
          <Button
            ref={handleRef}
            disabled={busy}
            variant="ghost"
            size="icon"
            className="size-11 touch-none cursor-grab text-muted-foreground active:cursor-grabbing"
            aria-label={t('move', { name })}
          >
            <GripVerticalIcon aria-hidden="true" className="size-5" />
          </Button>
        ) : (
          <span className="w-11 shrink-0" />
        )}
        {count > 1 ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  className="h-auto min-h-11 min-w-0 flex-1 justify-start gap-3 px-0 text-start whitespace-normal"
                  disabled={busy}
                />
              }
            >
              {children}
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {Array.from({ length: count }, (_, position) => (
                <DropdownMenuItem
                  key={position}
                  disabled={position === index}
                  onClick={() => change(position)}
                >
                  {t('position', { position: position + 1 })}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3 text-sm">{children}</div>
        )}
      </div>
      {body}
    </div>
  )
}

export default function AccountOrder({
  data,
  save,
  close,
  busy,
  error,
}: ChangeProps & { data: AccountDirectory }) {
  const t = useTranslations('financePreview')
  const all = blocks(data, t('noAccountGroup'))
  const initial = all.filter((group) => group.id || group.items.length)
  const [rows, setRows] = useState<List>(initial)
  const facts = latestFacts(data)
  const groups = rows.map((row) => row.id)
  if (!groups.includes(null)) groups.splice(data.ungroupedAt, 0, null)
  function change(list: string, from: number, to: number) {
    if (busy || from === to || to < 0) return
    setRows(
      list === 'groups'
        ? move(rows, from, to)
        : rows.map((row) =>
            groupKey(row.id) === list ? { ...row, items: move(row.items, from, to) } : row
          )
    )
  }
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          <span className="sm:hidden">{t('directory.shortOrder')}</span>
          <span className="max-sm:hidden">{t('directory.sort')}</span>
        </h2>
        <div className="flex gap-2">
          <Button className="min-h-11" variant="outline" disabled={busy} onClick={close}>
            {t('cancel')}
          </Button>
          <Button
            className="min-h-11"
            disabled={busy || JSON.stringify(initial) === JSON.stringify(rows)}
            onClick={() =>
              save({ groups, accounts: rows.flatMap((row) => row.items.map((item) => item.id)) })
            }
          >
            {t('save')}
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t('directory.sortHint')}</p>
      <ChangeError error={error} />
      <div className="relative grid gap-4">
        <DragDropProvider
          onDragEnd={({ operation, canceled }) => {
            const { source } = operation
            if (!canceled && isSortable(source) && source.group === source.initialGroup)
              change(String(source.group), source.initialIndex, source.index)
          }}
        >
          {rows.map(({ id, name, items }, index) => (
            <SortRow
              key={groupKey(id)}
              id={groupKey(id)}
              list="groups"
              count={rows.length}
              index={index}
              name={name}
              busy={busy}
              change={(to) => change('groups', index, to)}
              body={
                <div className="divide-y border-t empty:hidden">
                  {items.map((item, i) => (
                    <SortRow
                      key={item.id}
                      id={item.id}
                      list={groupKey(id)}
                      count={items.length}
                      index={i}
                      name={item.name}
                      busy={busy}
                      change={(to) => change(groupKey(id), i, to)}
                    >
                      <AccountSummary compact item={item} fact={facts.get(item.id)} />
                    </SortRow>
                  ))}
                </div>
              }
            >
              <span className="font-semibold wrap-anywhere">{name}</span>
            </SortRow>
          ))}
        </DragDropProvider>
      </div>
    </div>
  )
}
