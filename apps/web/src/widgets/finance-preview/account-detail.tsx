import { useLocale, useTranslations } from 'next-intl'
import { accountProperties, type AccountProperty, type ManagedAccount } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeftIcon, PencilIcon, PlusIcon, XIcon } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Disclosure } from '@/shared/ui/disclosure'
import { Skeleton } from '@/shared/ui/skeleton'

import { AccountSummary, type latestFacts } from './account-summary'
import { asJournalRow, financeKey, listOperations, moscowMinute } from './journal-api'
import { type Kind, money, numericDate, type Operation } from './model'

export type AccountActions = {
  owner: QueryOwner
  open: (kind: Kind, id: string) => void
  edit: (row: Operation) => void
}

function AccountInfo({ item }: { item: ManagedAccount }) {
  const locale = useLocale()
  const t = useTranslations('financePreview.directory')
  const { principal, maturity, opened, ends } = item.details
  const days = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 86400000
  function display(field: AccountProperty, value: string) {
    if (field === 'principal' || field === 'maturity' || field === 'limit')
      return money(Math.round(Number(value) * 100), locale)
    if (field === 'rate')
      return Number(value).toLocaleString(locale, { maximumFractionDigits: 4 }) + '%'
    if (field === 'opened' || field === 'ends') return numericDate(value, locale)
    if (value === 'daily' && field === 'basis') return t('dailyBalance')
    if (
      (field === 'payout' || field === 'basis' || field === 'investmentKind') &&
      (value === 'daily' ||
        value === 'monthly' ||
        value === 'minimum' ||
        value === 'brokerage' ||
        value === 'iis')
    )
      return t(value)
    if (field === 'lastFour') return t('masked', { digits: value })
    return value
  }
  const fields: AccountProperty[] = [
    ...accountProperties[item.accountType].filter(
      (field) => field !== 'ends' && field !== 'maturity'
    ),
    'note',
  ]
  return (
    <dl className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3 text-sm [&_dt]:text-muted-foreground [&_dd]:text-end [&_dd]:font-medium [&_dd]:wrap-anywhere [&_dd]:tabular-nums">
      <dt>{t('type')}</dt>
      <dd>{t(item.accountType)}</dd>
      {fields.map(
        (field) =>
          item.details[field] && (
            <div className="contents" key={field}>
              <dt>
                {field === 'principal' ||
                field === 'maturity' ||
                field === 'limit' ||
                field === 'rate'
                  ? t(`${field}Label`)
                  : t(field)}
              </dt>
              <dd className="wrap-anywhere">{display(field, item.details[field])}</dd>
            </div>
          )
      )}
      {principal && maturity && (
        <>
          <dt>{t('forecast')}</dt>
          <dd>
            {money(
              Math.round(Number(maturity) * 100) - Math.round(Number(principal) * 100),
              locale
            )}
          </dd>
        </>
      )}
      {opened && ends && (
        <>
          <dt>{t('duration')}</dt>
          <dd>{days(opened, ends)}</dd>
        </>
      )}
      {ends && (
        <>
          <dt>{t('remaining')}</dt>
          <dd>{Math.max(0, days(moscowMinute(new Date()).slice(0, 10), ends))}</dd>
        </>
      )}
    </dl>
  )
}

function Recent({
  owner,
  item,
  edit,
}: Pick<AccountActions, 'owner' | 'edit'> & { item: ManagedAccount }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const query = useQuery({
    queryKey: [...financeKey(owner), 'operations', 'account', item.id],
    queryFn: ({ signal }) => listOperations(owner, null, signal, { accountId: item.id }),
  })
  if (query.isError)
    return (
      <>
        <ApiErrorAlert error={query.error} />
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t('retryJournal')}
        </Button>
      </>
    )
  if (!query.data)
    return (
      <div aria-busy="true" className="grid gap-2">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    )
  if (!query.data.items.length)
    return <p className="text-sm text-muted-foreground">{t('directory.none')}</p>
  return (
    <div className="grid min-w-0 divide-y">
      {query.data.items.slice(0, 8).map((row) => (
        <Button
          key={row.id}
          variant="ghost"
          className="h-auto min-h-14 w-full min-w-0 justify-between gap-3 whitespace-normal"
          onClick={() => edit(asJournalRow(row))}
        >
          <span className="grid min-w-0 gap-1 text-start">
            <span className="wrap-anywhere">
              {row.merchant || row.description || row.category || t(row.kind)}
            </span>
            <small className="text-muted-foreground">
              {numericDate(moscowMinute(new Date(row.occurredAt)).slice(0, 10), locale)}
            </small>
          </span>
          <span className="tabular-nums">
            {money(row.kind === 'expense' ? -row.amountMinor : row.amountMinor, locale)}
          </span>
        </Button>
      ))}
    </div>
  )
}

export function AccountDetail({
  item,
  group,
  facts,
  back,
  change,
  archive,
  owner,
  edit,
  open,
}: AccountActions & {
  item: ManagedAccount
  group: string
  facts: ReturnType<typeof latestFacts>
  back: () => void
  change: () => void
  archive: () => void
}) {
  const c = useTranslations('financePreview')
  const locale = useLocale()
  const { ends, maturity } = item.details
  return (
    <Card className="min-w-0 gap-4 p-4 motion-safe:animate-in motion-safe:fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" className="-ms-2 min-h-11 lg:hidden" onClick={back}>
          <ArrowLeftIcon aria-hidden="true" />
          {c('directory.back')}
        </Button>
        <p className="hidden min-w-0 flex-1 text-sm wrap-anywhere text-muted-foreground lg:block">
          {group}
        </p>
        <Button variant="outline" className="min-h-11" onClick={change}>
          <PencilIcon aria-hidden="true" />
          {c('editAccount')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="hidden size-11 lg:inline-flex"
          aria-label={c('close')}
          onClick={back}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <p className="text-sm break-words text-muted-foreground lg:hidden">{group}</p>
      <h2 className="flex items-center gap-3">
        <AccountSummary item={item} fact={facts.get(item.id)} />
      </h2>
      {item.accountType === 'deposit' && (ends || maturity) && (
        <dl className="flex flex-wrap items-end justify-between gap-3 rounded-xl bg-muted p-4">
          {ends && (
            <div>
              <dt className="text-xs text-muted-foreground">{c('directory.ends')}</dt>
              <dd className="mt-1 font-medium tabular-nums">{numericDate(ends, locale)}</dd>
            </div>
          )}
          {maturity && (
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{c('directory.maturityLabel')}</dt>
              <dd className="mt-1 text-xl font-semibold wrap-anywhere tabular-nums">
                {money(Math.round(Number(maturity) * 100), locale)}
              </dd>
            </div>
          )}
        </dl>
      )}
      {!item.archived && (
        <div className="flex flex-wrap gap-2">
          {item.allowExpense && (
            <Button className="min-h-11 flex-1" onClick={() => open('expense', item.id)}>
              <PlusIcon aria-hidden="true" />
              {c('addExpense')}
            </Button>
          )}
          {item.allowIncome && (
            <Button
              className="min-h-11 flex-1"
              variant="outline"
              onClick={() => open('income', item.id)}
            >
              <PlusIcon aria-hidden="true" />
              {c('addIncome')}
            </Button>
          )}
        </div>
      )}
      <Disclosure animated label={c('directory.details')}>
        <AccountInfo item={item} />
      </Disclosure>
      <h3 className="font-semibold">{c('directory.recent')}</h3>
      <Recent owner={owner} item={item} edit={edit} />
      <Button className="min-h-11" variant="outline" onClick={archive}>
        {c(item.archived ? 'restore' : 'archive')}
      </Button>
    </Card>
  )
}
