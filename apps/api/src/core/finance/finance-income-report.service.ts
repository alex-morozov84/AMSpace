import { Injectable } from '@nestjs/common'

import type {
  FinanceIncomeReport,
  FinanceIncomeReportOperationsQuery,
  FinanceIncomeReportQuery,
  FinanceOperationList,
} from '@amcore/shared'

import { NotFoundException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

import { calculateFinanceIncome } from './finance-income-calculation.js'
import { financeIncomePeriod } from './finance-income-period.js'
import {
  financeCashTotals,
  financeIncomeDeductions,
  financeIncomeMonths,
  financeIncomeOperationPage,
} from './finance-income-report-queries.js'
import { calculateSelectedIncome, type IncomeProject } from './finance-income-selection.js'
import { FinanceSessionService } from './finance-session.service.js'

async function readGroup(
  db: Prisma.TransactionClient,
  ownerId: string,
  scope: FinanceIncomeReportQuery & { groupId: string }
): Promise<{
  id: string
  name: string
  choices: { id: string; value: string; archived: boolean }[]
}> {
  const group = await db.financeCategoryGroup.findFirst({
    where: { ownerId, id: scope.groupId, kind: 'income' },
    select: {
      id: true,
      name: true,
      choices: {
        where: { categoryKey: '' },
        select: { id: true, value: true, archived: true },
        orderBy: { nameKey: 'asc' },
      },
    },
  })
  if (!group || (scope.categoryId && !group.choices.some(({ id }) => id === scope.categoryId))) {
    throw new NotFoundException('Finance income group or category')
  }
  return group
}

async function readSelectionCatalog(
  db: Prisma.TransactionClient,
  ownerId: string,
  scope: FinanceIncomeReportQuery
): Promise<IncomeProject[]> {
  const projects = scope.categoryIds?.toLowerCase().split(',') ?? []
  const groups = scope.excludedCategoryIds ? (scope.groupIds?.toLowerCase().split(',') ?? []) : []
  if (!projects.length && !groups.length) return []
  return db.financeCatalogChoice.findMany({
    where: {
      ownerId,
      group: 'income',
      categoryKey: '',
      OR: [{ id: { in: projects } }, { groupId: { in: groups } }],
    },
    select: { id: true, groupId: true, categoryGroup: { select: { name: true } } },
  })
}

async function explainCashFlow(
  db: Prisma.TransactionClient,
  ownerId: string,
  period: FinanceIncomeReportQuery & { futureMonth?: string },
  totals: FinanceIncomeReport['totals']
): Promise<FinanceIncomeReport['cashFlowDifference']> {
  if (period.groupId || period.groupIds || period.categoryIds) return
  const cash = await financeCashTotals(db, ownerId, period)
  return {
    pendingIncomeMinor: cash.pendingIncome,
    otherExpenseMinor: String(
      BigInt(cash.expense) -
        BigInt(totals.directDeductionMinor) -
        BigInt(totals.groupDeductionMinor)
    ),
  }
}

@Injectable()
export class FinanceIncomeReportService {
  constructor(private readonly session: FinanceSessionService) {}

  summary(ownerId: string, scope: FinanceIncomeReportQuery): Promise<FinanceIncomeReport> {
    return this.session.forOwner(
      ownerId,
      async (db) => {
        const { months, futureMonth } = financeIncomePeriod(scope)
        const selectedGroup = scope.groupId
          ? await readGroup(db, ownerId, { ...scope, groupId: scope.groupId })
          : undefined
        const catalog = await readSelectionCatalog(db, ownerId, scope)
        const period = { ...scope, futureMonth }
        const income = months.length ? await financeIncomeMonths(db, ownerId, period) : []
        const deductions = months.length ? await financeIncomeDeductions(db, ownerId, period) : []
        const calculated = selectedGroup
          ? calculateFinanceIncome(months, income, deductions, scope.categoryId)
          : calculateSelectedIncome(scope, months, income, deductions, catalog)
        const cashFlowDifference = await explainCashFlow(db, ownerId, period, calculated.totals)
        return {
          scope,
          group: selectedGroup ? { id: selectedGroup.id, name: selectedGroup.name } : null,
          categories: (selectedGroup?.choices ?? []).map(({ id, value, archived }) => ({
            id,
            name: value,
            archived,
          })),
          currency: 'RUB',
          ...calculated,
          ...(cashFlowDifference && { cashFlowDifference }),
        }
      },
      'RepeatableRead'
    )
  }

  operations(
    ownerId: string,
    query: FinanceIncomeReportOperationsQuery
  ): Promise<FinanceOperationList> {
    return this.session.forOwner(
      ownerId,
      async (db) => {
        const { months } = financeIncomePeriod(query)
        if (query.groupId) await readGroup(db, ownerId, { ...query, groupId: query.groupId })
        if (!months.includes(query.month)) return { items: [], next: null }
        return financeIncomeOperationPage(db, ownerId, query)
      },
      'RepeatableRead'
    )
  }
}
