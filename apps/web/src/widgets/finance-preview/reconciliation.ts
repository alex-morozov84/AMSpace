import { exactMoney } from './exact-money'
import type { Account, Point } from './model'

export function signed(value: bigint, locale: string) {
  return (value > BigInt(0) ? '+' : '') + exactMoney(value, locale)
}

export function includedTotal(accounts: Account[], balances: Point['balances']) {
  return accounts.reduce((sum, a) => {
    const value = balances[a.id]
    return a.includeInTotal !== false && value !== undefined && Number.isSafeInteger(value)
      ? sum + BigInt(value)
      : sum
  }, BigInt(0))
}

export function partial(accounts: Account[], balances: Point['balances']) {
  return accounts.some(
    (a) => !a.archived && a.includeInTotal !== false && !Object.hasOwn(balances, a.id)
  )
}

export function presetStart(points: Point[], months: number) {
  const last = points.at(-1)
  if (!last || points.length < 2 || !months) return points[0]
  const cutoff = new Date(last.at + ':00Z')
  const day = cutoff.getUTCDate()
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months, 1)
  const end = new Date(cutoff)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  cutoff.setUTCDate(Math.min(day, end.getUTCDate()))
  const distance = (p: Point) => Math.abs(Date.parse(p.at + ':00Z') - cutoff.getTime())
  return points.slice(0, -1).reduce((best, p) => (distance(p) < distance(best) ? p : best))
}

export type ReportBounds = { after: string; through: string }
