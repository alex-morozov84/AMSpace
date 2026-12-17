import { HttpStatus, Injectable } from '@nestjs/common'

import {
  FINANCE_CATALOG_DUPLICATE_NAME,
  type FinanceCatalogEntryEdit,
  type FinanceCatalogEntryInput,
  type FinanceCatalogLinkInput,
  financeCatalogNameKey,
  type FinanceCatalogSearch,
  type FinanceCatalogSearchPage,
  type FinanceCategoryGroup,
  type FinanceCategoryGroupInput,
} from '@amcore/shared'

import {
  AppException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '../../common/exceptions/index.js'
import type {
  FinanceCatalogChoice,
  FinanceCategoryGroup as GroupRow,
  Prisma,
} from '../../generated/prisma/client.js'

import { applyCatalogRename, lockFinanceCatalog } from './finance-catalog-rename.js'
import { recentFinanceCatalog, searchFinanceCatalog } from './finance-catalog-search.js'
import { FinanceSessionService } from './finance-session.service.js'

const key = financeCatalogNameKey

async function requireGroup(
  db: Prisma.TransactionClient,
  ownerId: string,
  id: string,
  kind: FinanceCatalogChoice['group']
): Promise<GroupRow> {
  const group = await db.financeCategoryGroup.findUnique({ where: { ownerId_id: { ownerId, id } } })
  if (!group || group.kind !== kind || kind === 'merchant')
    throw new NotFoundException('Finance category group')
  return group
}

async function requireEntry(
  db: Prisma.TransactionClient,
  ownerId: string,
  id: string
): Promise<FinanceCatalogChoice> {
  const entry = await db.financeCatalogChoice.findUnique({ where: { ownerId_id: { ownerId, id } } })
  if (!entry || entry.categoryKey) {
    throw new NotFoundException('Finance catalog entry')
  }
  return entry
}

@Injectable()
export class FinanceCatalogManagementService {
  constructor(private readonly session: FinanceSessionService) {}

  search(ownerId: string, input: FinanceCatalogSearch): Promise<FinanceCatalogSearchPage> {
    return this.session.forOwner(ownerId, (db) => searchFinanceCatalog(db, ownerId, input))
  }

  recent(ownerId: string): ReturnType<typeof recentFinanceCatalog> {
    return this.session.forOwner(ownerId, (db) => recentFinanceCatalog(db, ownerId))
  }

  groups(
    ownerId: string,
    kind: 'income' | 'expense' = 'expense'
  ): Promise<{ items: FinanceCategoryGroup[] }> {
    return this.session.forOwner(ownerId, async (db) => ({
      items: await db.financeCategoryGroup.findMany({
        where: { ownerId, kind },
        orderBy: { nameKey: 'asc' },
        select: { id: true, name: true },
      }),
    }))
  }

  setGroup(
    ownerId: string,
    { id, name, kind = 'expense' }: FinanceCategoryGroupInput
  ): Promise<FinanceCategoryGroup> {
    return this.write(ownerId, async (db) => {
      const current = await db.financeCategoryGroup.findUnique({
        where: { ownerId_id: { ownerId, id } },
      })
      if (current && current.kind !== kind) throw new NotFoundException('Finance category group')
      const nameKey = key(name)
      const existing = await db.financeCategoryGroup.findUnique({
        where: { ownerId_kind_nameKey: { ownerId, kind, nameKey } },
      })
      if (existing && existing.id !== id)
        throw new AppException(
          'Finance category group already exists',
          HttpStatus.CONFLICT,
          FINANCE_CATALOG_DUPLICATE_NAME
        )
      return db.financeCategoryGroup.upsert({
        where: { ownerId_id: { ownerId, id } },
        create: { ownerId, id, kind, name, nameKey },
        update: { name, nameKey },
        select: { id: true, name: true },
      })
    })
  }

  removeGroup(ownerId: string, id: string, kind: 'income' | 'expense' = 'expense'): Promise<void> {
    return this.write(ownerId, async (db) => {
      await requireGroup(db, ownerId, id, kind)
      if (
        await db.financeDeductionLink.findFirst({
          where: { ownerId, incomeGroupId: id },
          select: { expenseCategoryId: true },
        })
      ) {
        throw new ConflictException('Remove or transfer deduction links before deleting this group')
      }
      await db.financeCatalogChoice.updateMany({
        where: { ownerId, group: kind, groupId: id },
        data: { groupId: null },
      })
      await db.financeCategoryGroup.delete({ where: { ownerId_id: { ownerId, id } } })
    })
  }

  createEntry(ownerId: string, input: FinanceCatalogEntryInput): Promise<void> {
    return this.write(ownerId, async (db) => {
      if (input.groupId) await requireGroup(db, ownerId, input.groupId, input.kind)
      const [entry] = await db.financeCatalogChoice.createManyAndReturn({
        data: {
          ownerId,
          group: input.kind,
          favorite: input.favorite,
          nameKey: key(input.name),
          value: input.name,
          groupId: input.groupId,
        },
        skipDuplicates: true,
      })
      if (!entry)
        throw new AppException(
          'Finance catalog entry already exists',
          HttpStatus.CONFLICT,
          FINANCE_CATALOG_DUPLICATE_NAME
        )
      await this.applyLinks(db, entry, input.changes)
    })
  }

  editEntry(ownerId: string, input: FinanceCatalogEntryEdit): Promise<void> {
    return this.write(ownerId, async (db) => {
      let entry = await requireEntry(db, ownerId, input.id)
      if (input.rename) {
        if (input.rename.group !== entry.group || key(input.rename.from) !== entry.nameKey)
          throw new ConflictException('Finance catalog entry changed')
        const result = await applyCatalogRename(db, ownerId, input.rename)
        entry = await db.financeCatalogChoice.findUniqueOrThrow({
          where: {
            ownerId_group_categoryKey_nameKey: {
              ownerId,
              group: entry.group,
              categoryKey: '',
              nameKey: key(result.destination),
            },
          },
        })
      }
      if (input.groupId) await requireGroup(db, ownerId, input.groupId, entry.group)
      const updated = await db.financeCatalogChoice.update({
        where: { ownerId_id: { ownerId, id: entry.id } },
        data: {
          groupId: input.rename?.expected.merge ? undefined : input.groupId,
          archived: input.archived,
          favorite: input.rename?.expected.merge ? undefined : input.favorite,
        },
      })
      await this.applyLinks(db, updated, input.changes)
    })
  }

  setLink(ownerId: string, input: FinanceCatalogLinkInput): Promise<void> {
    return this.write(ownerId, async (db) => {
      const category = await requireEntry(db, ownerId, input.categoryId)
      const place = await requireEntry(db, ownerId, input.placeId)
      await this.writeLink(db, category, place, input)
    })
  }

  private async applyLinks(
    db: Prisma.TransactionClient,
    entry: Awaited<ReturnType<typeof requireEntry>>,
    changes: FinanceCatalogEntryEdit['changes']
  ): Promise<void> {
    for (const change of changes ?? []) {
      const other = await requireEntry(db, entry.ownerId, change.id)
      const [category, place] = entry.group === 'expense' ? [entry, other] : [other, entry]
      await this.writeLink(db, category, place, change)
    }
  }

  private async writeLink(
    db: Prisma.TransactionClient,
    category: Awaited<ReturnType<typeof requireEntry>>,
    place: Awaited<ReturnType<typeof requireEntry>>,
    input: Pick<FinanceCatalogLinkInput, 'linked' | 'favorite'>
  ): Promise<void> {
    if (category.group !== 'expense' || place.group !== 'merchant') {
      throw new BadRequestException('Expected an expense category and a payment place')
    }
    if (category.archived || place.archived)
      throw new ConflictException('Finance catalog entry is archived')
    const identity = {
      ownerId: category.ownerId,
      group: 'merchant' as const,
      categoryKey: category.nameKey,
      nameKey: place.nameKey,
    }
    const state = { favorite: input.favorite, unlinked: !input.linked }
    await db.financeCatalogChoice.upsert({
      where: { ownerId_group_categoryKey_nameKey: identity },
      create: { ...identity, ...state, value: place.value, category: category.value },
      update: state,
    })
  }

  private write<T>(
    ownerId: string,
    operation: (db: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      return operation(db)
    })
  }
}
