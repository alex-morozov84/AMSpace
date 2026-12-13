import { useLocale, useTranslations } from 'next-intl'
import type { AccountDirectory, ManagedAccount } from '@amcore/shared'
import {
  BanknoteIcon,
  ChartCandlestickIcon,
  CreditCardIcon,
  LandmarkIcon,
  LayersIcon,
  PiggyBankIcon,
  VaultIcon,
  WalletCardsIcon,
  WalletIcon,
} from 'lucide-react'

import { exactMoney } from './exact-money'
import { moscowMinute } from './journal-api'
import { momentLabel, numericDate } from './model'

const icons = {
  debit: WalletCardsIcon,
  credit: CreditCardIcon,
  current: LandmarkIcon,
  savings: PiggyBankIcon,
  deposit: VaultIcon,
  cash: BanknoteIcon,
  wallet: WalletIcon,
  investment: ChartCandlestickIcon,
  other: LayersIcon,
}

type Fact = { amount: bigint; at: string }

export function latestFacts(data: AccountDirectory) {
  const facts = new Map<string, Fact>()
  for (const point of data.snapshots) {
    for (const balance of point.balances)
      facts.set(balance.accountId, { amount: BigInt(balance.amountMinor), at: point.capturedAt })
  }
  return facts
}

export function groupFact(items: ManagedAccount[], facts: Map<string, Fact>) {
  const at = facts.get(items[0]?.id ?? '')?.at
  if (!at || !items.every((item) => facts.get(item.id)?.at === at)) return
  return items.reduce((total, item) => total + facts.get(item.id)!.amount, BigInt(0))
}

export function AccountIcon({ type = 'other' }: { type?: ManagedAccount['accountType'] }) {
  const Icon = icons[type]
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-selection/10 text-selection dark:text-foreground">
      <Icon aria-hidden="true" className="size-5" />
    </span>
  )
}
export function AccountSummary({
  item,
  fact,
  compact,
}: {
  item: ManagedAccount
  fact?: Fact
  compact?: boolean
}) {
  const t = useTranslations('financePreview.directory')
  const locale = useLocale()

  const { lastFour, rate, ends } = item.details
  const subtitle = [
    lastFour && t('masked', { digits: lastFour }),
    rate && Number(rate).toLocaleString(locale, { maximumFractionDigits: 4 }) + '%',
    ends && t('until', { date: numericDate(ends, locale) }),
  ]
    .filter(Boolean)
    .join(' / ')
  return (
    <>
      <AccountIcon type={item.accountType} />
      <span className="grid min-w-0 flex-1 gap-1 text-start">
        <span className="font-medium wrap-anywhere">{item.name}</span>
        <span className="text-xs text-muted-foreground">{subtitle || t(item.accountType)}</span>
      </span>
      <span className="grid max-w-[48%] gap-1 text-end tabular-nums">
        {fact ? (
          <>
            <span className="font-semibold wrap-anywhere">{exactMoney(fact.amount, locale)}</span>
            <span className={compact ? 'sr-only' : 'text-xs text-muted-foreground'}>
              {momentLabel(moscowMinute(new Date(fact.at)), locale)}
            </span>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">{t('unknown')}</span>
        )}
      </span>
    </>
  )
}
