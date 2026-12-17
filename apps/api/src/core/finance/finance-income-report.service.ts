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
  financeIncomeDeductions,
  financeIncomeMonths,
  financeIncomeOperationPage,
} from './finance-income-report-queries.js'
import { FinanceSessionService } from './finance-session.service.js'

async function readGroup(
  db: Prisma.TransactionClient,
  ownerId: string,
  scope: FinanceIncomeReportQuery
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

@Injectable()
export class FinanceIncomeReportService {
  constructor(private readonly session: FinanceSessionService) {}

  summary(ownerId: string, scope: FinanceIncomeReportQuery): Promise<FinanceIncomeReport> {
    return this.session.forOwner(
      ownerId,
      async (db) => {
        const { months, futureMonth } = financeIncomePeriod(scope)
        const { choices, ...group } = await readGroup(db, ownerId, scope)
        const period = { ...scope, futureMonth }
        const income = months.length ? await financeIncomeMonths(db, ownerId, period) : []
        const deductions = months.length ? await financeIncomeDeductions(db, ownerId, period) : []
        return {
          scope,
          group,
          categories: choices.map(({ id, value, archived }) => ({ id, name: value, archived })),
          currency: 'RUB',
          ...calculateFinanceIncome(months, income, deductions, scope.categoryId),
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
        await readGroup(db, ownerId, query)
        if (!months.includes(query.month)) return { items: [], next: null }
        return financeIncomeOperationPage(db, ownerId, query)
      },
      'RepeatableRead'
    )
  }
}
