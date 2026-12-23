import type {
  FinanceIncomeReportOperationsQuery,
  FinanceIncomeReportQuery,
  FinanceOperationList,
} from '@amcore/shared'

import { Prisma } from '../../generated/prisma/client.js'

import type { DeductionRow, IncomeMonthRow } from './finance-income-calculation.js'
import { financeOperationPageSize, listFinanceOperations } from './finance-operations.service.js'

type Period = FinanceIncomeReportQuery & { futureMonth?: string }

function eligibleOperations(ownerId: string, period: Period): Prisma.Sql {
  return Prisma.sql`
    o."ownerId" = ${ownerId}
    AND o."occurredAt" > ${new Date(period.after)}
    AND o."occurredAt" <= ${new Date(period.through)}
    ${period.futureMonth ? Prisma.sql`AND o."occurredAt" < ${period.futureMonth + '-01'}::timestamp AT TIME ZONE 'Europe/Moscow'` : Prisma.empty}
    ${
      period.accountScope === 'reconciliation'
        ? Prisma.sql`
      AND (o."accountId" IS NULL OR EXISTS (
        SELECT 1 FROM finance.accounts a
        WHERE a."ownerId" = o."ownerId" AND a.id = o."accountId" AND a."includeInTotal"
      ))
    `
        : Prisma.empty
    }`
}

function categorizedOperations(
  ownerId: string,
  period: Period,
  kind: 'income' | 'expense'
): Prisma.Sql {
  return Prisma.sql`
    FROM finance.operations o
    ${kind === 'income' ? Prisma.sql`LEFT JOIN` : Prisma.sql`JOIN`}
    finance.catalog_choices c
      ON c."ownerId" = o."ownerId"
      AND c."group"::text = o.kind::text
      AND c."categoryKey" = ''
      AND c."nameKey" = lower(normalize(o.category))
    WHERE ${eligibleOperations(ownerId, period)}
      AND o.category IS NOT NULL AND NOT o."needsReview"
      AND o.kind = ${kind}::finance."FinanceOperationKind"`
}

function groupIncome(ownerId: string, period: Period): Prisma.Sql {
  return Prisma.sql`${categorizedOperations(ownerId, period, 'income')}
    ${period.groupId ? Prisma.sql`AND c."groupId" = ${period.groupId}::uuid` : Prisma.empty}`
}

function selectedIncome(scope: FinanceIncomeReportQuery): Prisma.Sql {
  const { groupIds, categoryIds, excludedCategoryIds } = scope
  if (scope.categoryId) return Prisma.sql`AND c.id = ${scope.categoryId}::uuid`
  if (!groupIds && !categoryIds) return Prisma.empty
  return Prisma.sql`AND (
    c.id = ANY(string_to_array(${categoryIds ?? ''}, ',')::uuid[])
    OR (c."groupId" = ANY(string_to_array(${groupIds ?? ''}, ',')::uuid[])
      AND c.id <> ALL(string_to_array(${excludedCategoryIds ?? ''}, ',')::uuid[]))
  )`
}

export async function financeIncomeMonths(
  db: Prisma.TransactionClient,
  ownerId: string,
  period: Period
): Promise<IncomeMonthRow[]> {
  const rows = await db.$queryRaw<(Omit<IncomeMonthRow, 'amount'> & { amount: string })[]>`
    SELECT to_char(o."occurredAt" AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month,
      coalesce(c.id::text, 'uncatalogued') AS "categoryId", c."groupId",
      sum(o."amountMinor")::text AS amount, count(*) AS count
    ${groupIncome(ownerId, period)}
    GROUP BY 1, 2, 3
  `
  return rows.map(({ amount, ...row }) => ({ ...row, amount: BigInt(amount) }))
}

export async function financeIncomeDeductions(
  db: Prisma.TransactionClient,
  ownerId: string,
  period: Period
): Promise<DeductionRow[]> {
  const expenses = categorizedOperations(ownerId, period, 'expense')
  const rows = await db.$queryRaw<(Omit<DeductionRow, 'amount'> & { amount: string })[]>`
    SELECT link."incomeCategoryId" AS "categoryId",
      coalesce(link."incomeGroupId", target."groupId") AS "groupId",
      sum(expense."amountMinor")::text AS amount
    FROM (
      SELECT c.id, o."amountMinor"
      ${expenses}
    ) expense
    JOIN finance.deduction_links link
      ON link."ownerId" = ${ownerId} AND link."expenseCategoryId" = expense.id
    LEFT JOIN finance.catalog_choices target
      ON target."ownerId" = link."ownerId" AND target.id = link."incomeCategoryId"
    ${period.groupId ? Prisma.sql`WHERE coalesce(link."incomeGroupId", target."groupId") = ${period.groupId}::uuid` : Prisma.empty}
    GROUP BY 1, 2
  `
  return rows.map(({ amount, ...row }) => ({ ...row, amount: BigInt(amount) }))
}

export async function financeCashTotals(
  db: Prisma.TransactionClient,
  ownerId: string,
  period: Period
): Promise<{ pendingIncome: string; expense: string }> {
  const [totals] = await db.$queryRaw<{ pendingIncome: string; expense: string }[]>`
    SELECT
      coalesce(sum(o."amountMinor") FILTER (
        WHERE o.kind = 'income' AND (o."needsReview" OR o.category IS NULL)
      ), 0)::text AS "pendingIncome",
      coalesce(sum(o."amountMinor") FILTER (WHERE o.kind = 'expense'), 0)::text AS expense
    FROM finance.operations o
    WHERE ${eligibleOperations(ownerId, period)}
  `
  return totals!
}

export async function financeIncomeOperationPage(
  db: Prisma.TransactionClient,
  ownerId: string,
  query: FinanceIncomeReportOperationsQuery
): Promise<FinanceOperationList> {
  const { month, before, beforeId } = query
  const monthStart = month + '-01'
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT o.id ${groupIncome(ownerId, query)}
      AND o."occurredAt" >= ${monthStart}::timestamp AT TIME ZONE 'Europe/Moscow'
      AND o."occurredAt" < (${monthStart}::timestamp + interval '1 month') AT TIME ZONE 'Europe/Moscow'
      ${selectedIncome(query)}
      ${before && beforeId ? Prisma.sql`AND (o."occurredAt", o.id) < (${new Date(before)}, ${beforeId}::uuid)` : Prisma.empty}
    ORDER BY o."occurredAt" DESC, o.id DESC
    LIMIT ${financeOperationPageSize + 1}
  `
  if (!rows.length) return { items: [], next: null }
  return listFinanceOperations(
    db,
    { ownerId, id: { in: rows.map(({ id }) => id) } },
    {
      includeSource: 'true',
      includeTags: 'true',
    }
  )
}
