import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ChevronLeftIcon, ChevronRightIcon, PencilIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Disclosure } from '@/shared/ui/disclosure'
import { ListPagination } from '@/shared/ui/list-pagination'

import { AccountGroups, pointAccounts } from './account-groups'
import { AccountIcon } from './account-summary'
import { FieldSelect } from './controls'
import { exactMoney } from './exact-money'
import { calendarFormat } from './finance-calendar'
import { type Account, type AccountGroup, momentLabel, money, type Point } from './model'
import { includedTotal, partial } from './reconciliation'

export function SnapshotHistory({
  points,
  accounts,
  groups,
  live,
  edit,
}: {
  points: Point[]
  accounts: Account[]
  groups: AccountGroup[]
  live: boolean
  edit: (point: Point) => void
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [selection, setPeriod] = useState('all')
  const [page, setPage] = useState(0)
  const ordered = [...points].reverse()
  const months = [...new Set(ordered.map((p) => p.at.slice(0, 7)))]
  const period = months.includes(selection) ? selection : 'all'
  const formatter = calendarFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const filtered = period === 'all' ? ordered : ordered.filter((p) => p.at.startsWith(period))
  const limit = 5
  const current = Math.min(page, Math.max(0, Math.ceil(filtered.length / limit) - 1))
  const offset = current * limit
  const visible = live ? filtered.slice(offset, offset + limit) : ordered
  return (
    <>
      {live && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t('history')}</h2>
          {points.length > limit && (
            <FieldSelect
              compact
              label={t('reconcile.historyPeriod')}
              value={period}
              change={(v) => {
                setPeriod(v)
                setPage(0)
              }}
              items={[
                { value: 'all', label: t('reconcile.allHistory') },
                ...months.map((value) => ({
                  value,
                  label: formatter.format(new Date(value + '-01T00:00Z')),
                })),
              ]}
            />
          )}
        </div>
      )}
      <div className="grid min-w-0 divide-y">
        {visible.map((point) => (
          <div key={point.id} className="relative min-w-0 py-1">
            <Disclosure
              animated
              className="min-w-0 [&>summary]:min-h-11 [&>summary]:ps-2 [&>summary]:pe-14"
              contentClassName="mx-1 mb-1 mt-1"
              label={
                <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  {momentLabel(point.at, locale)}
                  <strong className="text-foreground tabular-nums">
                    {exactMoney(includedTotal(accounts, point.balances), locale)}
                  </strong>
                </span>
              }
            >
              {live && partial(accounts, point.balances) && (
                <p className="mb-2 text-xs text-muted-foreground">{t('reconcile.partial')}</p>
              )}
              <AccountGroups
                accounts={pointAccounts(
                  accounts.filter(({ id }) => Object.hasOwn(point.balances, id)),
                  point,
                  groups
                )}
                groups={groups}
                expand
                balances={point.balances}
                renderAccount={(account) => (
                  <div
                    key={account.id}
                    className="flex min-h-14 min-w-0 items-center gap-3 px-3 py-2 text-sm"
                  >
                    <AccountIcon type={account.accountType} />
                    <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                      {account.name}
                      {account.includeInTotal === false && (
                        <span className="block text-xs text-muted-foreground">
                          {t('reconcile.excluded')}
                        </span>
                      )}
                    </span>
                    <span className="max-w-[48%] text-end font-semibold wrap-anywhere tabular-nums">
                      {money(point.balances[account.id]!, locale)}
                    </span>
                  </div>
                )}
              />
            </Disclosure>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="absolute end-1 top-1 size-11"
              aria-label={t('editSnapshot')}
              title={t('editSnapshot')}
              onClick={() => edit(point)}
            >
              <PencilIcon aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>

      {live && filtered.length > limit && (
        <ListPagination
          status={t('reconcile.page', {
            start: offset + 1,
            end: offset + visible.length,
            total: filtered.length,
          })}
          previous={
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              aria-label={t('reconcile.newer')}
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeftIcon />
            </Button>
          }
          next={
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              aria-label={t('reconcile.older')}
              disabled={offset + limit >= filtered.length}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRightIcon />
            </Button>
          }
        />
      )}
    </>
  )
}
