import { Injectable } from '@nestjs/common'

import type {
  FinanceDeductionLink,
  FinanceDeductionLinkCommand,
  FinanceDeductionLinks,
  FinanceDeductionTarget,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceDeductionLink as LinkRow, Prisma } from '../../generated/prisma/client.js'

import { lockFinanceCatalog } from './finance-catalog-rename.js'
import { FinanceSessionService } from './finance-session.service.js'

function targetOf(link: LinkRow): FinanceDeductionTarget {
  return link.incomeCategoryId
    ? { kind: 'category', id: link.incomeCategoryId }
    : { kind: 'group', id: link.incomeGroupId! }
}

function sameTarget(a: FinanceDeductionTarget | null, b: FinanceDeductionTarget | null): boolean {
  return a?.kind === b?.kind && a?.id === b?.id
}

async function requireCategory(
  db: Prisma.TransactionClient,
  ownerId: string,
  id: string,
  kind: 'expense' | 'income'
): Promise<{ archived: boolean }> {
  const category = await db.financeCatalogChoice.findFirst({
    where: { ownerId, id, group: kind, categoryKey: '' },
    select: { archived: true },
  })
  if (!category) throw new NotFoundException('Finance category')
  return category
}

async function requireTarget(
  db: Prisma.TransactionClient,
  ownerId: string,
  target: FinanceDeductionTarget
): Promise<void> {
  if (target.kind === 'group') {
    const group = await db.financeCategoryGroup.findFirst({
      where: { ownerId, id: target.id, kind: 'income' },
      select: { id: true },
    })
    if (!group) throw new NotFoundException('Finance income group')
  } else if ((await requireCategory(db, ownerId, target.id, 'income')).archived) {
    throw new ConflictException('Restore the income category before assigning a deduction')
  }
}

@Injectable()
export class FinanceDeductionLinksService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string): Promise<FinanceDeductionLinks> {
    return this.session.forOwner(ownerId, async (db) => ({
      items: (
        await db.financeDeductionLink.findMany({
          where: { ownerId },
          orderBy: { expenseCategoryId: 'asc' },
          include: {
            incomeCategory: { select: { value: true, categoryGroup: { select: { name: true } } } },
            incomeGroup: { select: { name: true } },
          },
        })
      ).map((row) => ({
        expenseCategoryId: row.expenseCategoryId,
        target: targetOf(row),
        targetName: row.incomeCategory?.value ?? row.incomeGroup?.name,
        targetGroupName: row.incomeCategory?.categoryGroup?.name,
      })),
    }))
  }

  set(ownerId: string, command: FinanceDeductionLinkCommand): Promise<FinanceDeductionLink> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      const { expenseCategoryId, target, expectedTarget } = command
      const expense = await requireCategory(db, ownerId, expenseCategoryId, 'expense')
      const key = { ownerId_expenseCategoryId: { ownerId, expenseCategoryId } }
      const current = await db.financeDeductionLink.findUnique({ where: key })
      const currentTarget = current ? targetOf(current) : null
      if (sameTarget(currentTarget, target)) return { expenseCategoryId, target }
      if (!sameTarget(currentTarget, expectedTarget))
        throw new ConflictException(
          'Finance deduction link changed. Read the current link before retrying'
        )
      if (target) {
        if (expense.archived)
          throw new ConflictException('Restore the expense category before assigning a deduction')
        await requireTarget(db, ownerId, target)
        const columns = {
          incomeCategoryId: target.kind === 'category' ? target.id : null,
          incomeGroupId: target.kind === 'group' ? target.id : null,
        }
        await db.financeDeductionLink.upsert({
          where: key,
          update: columns,
          create: { ownerId, expenseCategoryId, ...columns },
        })
      } else {
        await db.financeDeductionLink.delete({ where: key })
      }
      return { expenseCategoryId, target }
    })
  }
}
