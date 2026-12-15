import type { FinanceAccountType, FinanceTag } from '@amcore/shared'
import type { FinanceAttachmentInfo } from '@amcore/shared'

import fixture from './fixture.json'

export type Kind = 'expense' | 'income'
export type Choice = { value: string; mode?: 'create' | 'review' }
export type Attachment = {
  name: string
  url: string
  type?: string
  size?: number
  id?: string
  file?: File
}
export type Operation = {
  id: string
  kind: Kind
  at: string
  instant?: string
  amount: number
  category?: Choice
  tags?: FinanceTag[]
  tagDraft?: { id?: string; name: string }[]
  source?: { id?: string; name: string }
  merchant?: Choice
  attachMerchant?: boolean
  description?: string
  account?: string
  trip?: string
  note?: string
  receiptLinks?: string[]
  storedFiles?: FinanceAttachmentInfo[]
  files: Attachment[]
}
export type Trip = { id: string; name: string; start: string; end: string; note?: string }
export type Account = {
  id: string
  name: string
  archived?: boolean
  favorite?: boolean
  includeInTotal?: boolean
  accountType?: FinanceAccountType
  allowIncome?: boolean
  allowExpense?: boolean
  groupId?: string | null
}
export type AccountGroup = { id: string; name: string }
export type Point = {
  id: string
  at: string
  instant?: string
  balances: Record<string, number>
  accountGroups?: Record<string, string | null>
  note?: string
}

export const initialOperations = fixture.operations as Operation[]
export const initialTrips: Trip[] = fixture.trips
export const initialAccounts: Account[] = fixture.accounts
export const initialPoints: Point[] = fixture.points
export const sampleExpense = initialOperations[0]!
export const sampleCafe = initialOperations[1]!

export function currentMoment() {
  const value = new Date()
  return value.toLocaleDateString('sv-SE') + 'T' + value.toTimeString().slice(0, 5)
}
export function totals(rows: Operation[]) {
  return rows.reduce(
    (result, row) => {
      result[row.kind] += row.amount
      return result
    },
    { expense: 0, income: 0 }
  )
}
export const balanceTotal = (point: Point) =>
  Number(
    Object.values(point.balances).reduce((total, balance) => total + BigInt(balance), BigInt(0))
  )
export const categoryLabel = (row: Operation) =>
  !row.category || row.category.mode === 'review' ? 'needsReview' : row.category.value
export const money = (amount: number, locale: string) =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(amount / 100)
export const dateLabel = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(date + 'T00:00Z')
  )
export const numericDate = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00Z'))
export const tripDates = (trip: Trip, locale: string) =>
  numericDate(trip.start, locale) + ' - ' + numericDate(trip.end, locale)
export const momentLabel = (at: string, locale: string) =>
  dateLabel(at.slice(0, 10), locale) + ' / ' + at.slice(11, 16)
export const tripLabel = (trip: Trip, locale: string) => trip.name + ' / ' + tripDates(trip, locale)
