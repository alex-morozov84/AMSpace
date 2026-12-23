import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PrismaPg } from '@prisma/adapter-pg'
import { PostgreSqlContainer } from '@testcontainers/postgresql'
import { Client } from 'pg'

import { FinanceBalancesService } from '../src/core/finance/finance-balances.service'
import { FinanceCatalogManagementService } from '../src/core/finance/finance-catalog-management.service'
import { FinanceComparisonService } from '../src/core/finance/finance-comparison.service'
import { FinanceOperationsService } from '../src/core/finance/finance-operations.service'
import { FinanceReportsService } from '../src/core/finance/finance-reports.service'
import type { FinanceSessionService } from '../src/core/finance/finance-session.service'
import { FinanceSourcesController } from '../src/core/finance/finance-sources.controller'
import { type Prisma, PrismaClient } from '../src/generated/prisma/client'

import { e2eContainerLabels } from './e2e-owned-containers'

const target = '20261212165000_income_category_groups'
const dir = join(process.cwd(), 'prisma', 'migrations')
const sql = (name: string) => readFileSync(join(dir, name, 'migration.sql'), 'utf8')

async function snapshot(db: Client) {
  const tables = [
    'operations',
    'operation_receipts',
    'attachments',
    'tags',
    'operation_tags',
    'accounts',
    'catalog_choices',
  ]
  const result: Record<string, unknown> = {}
  for (const table of tables) {
    result[table] = (
      await db.query(
        "SELECT (to_jsonb(t) - 'sourceId')::text AS row FROM finance." + table + ' t ORDER BY 1'
      )
    ).rows
  }
  result.totals = (
    await db.query(
      `SELECT "ownerId",kind,date_trunc('month',"occurredAt") AS month,count(*),sum("amountMinor") FROM finance.operations GROUP BY 1,2,3 ORDER BY 1,2,3`
    )
  ).rows
  return result
}

it('upgrades mixed history without rewriting it and restricts income groups to their owner and kind', async () => {
  const container = await new PostgreSqlContainer('postgres:18-alpine')
    .withLabels(e2eContainerLabels())
    .start()
  const connectionString = container.getConnectionUri()
  const db = new Client({ connectionString })
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    await db.connect()
    await db.query(
      'CREATE SCHEMA core; CREATE SCHEMA finance; CREATE SCHEMA fitness; CREATE SCHEMA subscriptions'
    )
    for (const entry of readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name < target)
      .map((e) => e.name)
      .sort())
      await db.query(sql(entry))
    const accountId = randomUUID(),
      groupId = randomUUID(),
      incomeId = randomUUID()
    await db.query(
      `INSERT INTO core.users (id,email,"emailCanonical","updatedAt") VALUES ('a','a@example.test','a@example.test',now()),('b','b@example.test','b@example.test',now())`
    )
    await db.query(
      `INSERT INTO finance.accounts ("ownerId",id,name,"nameKey") VALUES ('a',$1,'Cash','cash')`,
      [accountId]
    )
    await db.query(
      `INSERT INTO finance.category_groups ("ownerId",id,name,"nameKey") VALUES ('a',$1,'Other','other')`,
      [groupId]
    )
    await db.query(
      `INSERT INTO finance.catalog_choices ("ownerId","group","nameKey",value,"groupId") VALUES ('a','expense','old','Old',$1),('a','income','old','Old',NULL)`,
      [groupId]
    )
    // Only the access gate is stubbed. All reads and writes use the test database.
    const session = {
      forOwner: <T>(_owner: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
        prisma.$transaction(fn),
    } as FinanceSessionService
    const operations = new FinanceOperationsService(session)
    const catalog = new FinanceCatalogManagementService(session)
    const original = {
      id: randomUUID(),
      kind: 'income' as const,
      category: 'Old',
      occurredAt: '2025-08-13T10:00:00.000Z',
      amountMinor: 10000000,
      currency: 'RUB' as const,
      needsReview: false,
      merchant: 'Legacy',
      description: 'Task 34',
      note: 'Estimate',
      accountId,
      tags: [{ name: 'Work' }],
      receiptLinks: ['https://example.test/receipt'],
    }
    await operations.create('a', original)
    const second = await operations.create('a', { ...original, id: randomUUID() })
    await operations.create('a', {
      ...original,
      id: randomUUID(),
      category: null,
      needsReview: true,
    })
    await operations.create('a', { ...original, id: randomUUID(), category: 'Unlisted' })
    await operations.create('a', { ...original, id: randomUUID(), kind: 'expense' })
    await operations.create('b', { ...original, accountId: null })
    await db.query(
      `INSERT INTO finance.attachments ("ownerId","operationId",id,name,"contentType","sizeBytes","contentHash","storageKey") VALUES ('a',$1,gen_random_uuid(),'a.pdf','application/pdf',32,repeat('a',64),'test-file')`,
      [original.id]
    )
    // Freeze the pre-source request digest independently of the current writer.
    await db.query(
      `UPDATE finance.operation_receipts SET "requestHash"=$1 WHERE "ownerId"='b' AND id=$2`,
      ['7b574fe312b86203374a2a312e931abe877570115ec7cb0e61e4a494a508df5d', original.id]
    )
    const before = await snapshot(db)
    await db.query(sql(target))
    expect(await snapshot(db)).toEqual(before)
    await db.query(sql('20261212190000_income_sources'))
    const beforeDeductions = await snapshot(db)
    await db.query(sql('20261217120000_finance_deduction_links'))
    expect(await snapshot(db)).toEqual(beforeDeductions)
    expect(await prisma.financeDeductionLink.count()).toBe(0)
    expect(await snapshot(db)).toEqual(before)
    expect(await prisma.financeOperation.count({ where: { sourceId: { not: null } } })).toBe(0)
    await operations.create('a', original)
    await operations.create('b', { ...original, accountId: null })
    await catalog.setGroup('a', { kind: 'income', id: incomeId, name: 'Other' })
    expect((await catalog.groups('a')).items).toEqual([{ id: groupId, name: 'Other' }])
    expect((await catalog.groups('a', 'income')).items).toEqual([{ id: incomeId, name: 'Other' }])
    await expect(catalog.removeGroup('a', incomeId)).rejects.toMatchObject({ status: 404 })
    await expect(catalog.setGroup('a', { id: incomeId, name: 'Changed' })).rejects.toMatchObject({
      status: 404,
    })
    await expect(
      catalog.createEntry('b', { kind: 'income', groupId: incomeId, name: 'Other' })
    ).rejects.toMatchObject({ status: 404 })
    await expect(
      catalog.createEntry('a', { kind: 'expense', groupId: incomeId, name: 'Other' })
    ).rejects.toMatchObject({ status: 404 })
    await catalog.createEntry('a', {
      kind: 'income',
      groupId: incomeId,
      name: 'Salary',
      favorite: true,
    })
    const [salary] = (await catalog.search('a', { kind: 'income', quick: 'true' })).items
    expect(salary).toMatchObject({ name: 'Salary', favorite: true, groupId: incomeId })
    await expect(catalog.editEntry('a', { id: salary!.id, groupId })).rejects.toMatchObject({
      status: 404,
    })
    await catalog.editEntry('a', { id: salary!.id, archived: true })
    expect((await catalog.search('a', { kind: 'income', archived: 'true' })).items).toContainEqual(
      expect.objectContaining({ id: salary!.id })
    )
    await catalog.editEntry('a', { id: salary!.id, archived: false })
    const { id, ...fields } = original
    const updated = await operations.update(
      'a',
      id,
      { ...fields, category: 'Salary', tags: undefined },
      true
    )
    expect(updated).toMatchObject({
      category: 'Salary',
      merchant: 'Legacy',
      accountId,
      amountMinor: original.amountMinor,
      receiptLinks: original.receiptLinks,
      tags: [{ name: 'Work' }],
    })
    expect((await operations.create('a', original)).category).toBe('Salary')
    expect(await operations.create('a', { ...original, id: second.id })).toEqual(second)
    expect((await snapshot(db)).totals).toEqual(before.totals)
    const reports = new FinanceReportsService(session)
    const tag = updated.tags![0]!.id
    expect(await reports.totals('a', { category: 'Old' })).toEqual({
      income: '10000000',
      expense: '10000000',
      count: 2,
    })
    expect(await reports.totals('a', { query: 'Salary', kind: 'income' })).toEqual({
      income: '10000000',
      expense: '0',
      count: 1,
    })
    expect((await reports.monthly('a', { tag })).tagBreakdown).toEqual([
      { category: 'Old', expense: '10000000' },
    ])
    expect((await reports.totals('a', { tag })).count).toBe(5)
    expect((await snapshot(db)).totals).toEqual(before.totals)
    const [old] = (await catalog.search('a', { kind: 'income', query: 'Old' })).items
    await catalog.editEntry('a', {
      id: old!.id,
      rename: {
        group: 'income',
        from: 'Old',
        to: 'Freelance',
        expected: { operations: 1, destination: 'Freelance', merge: false },
      },
    })
    expect(await reports.totals('a', { category: 'Old' })).toEqual({
      income: '0',
      expense: '10000000',
      count: 1,
    })
    expect((await reports.totals('b', { category: 'Old' })).count).toBe(1)
    await catalog.removeGroup('a', incomeId, 'income')
    expect(
      (await catalog.search('a', { kind: 'income', query: 'Salary' })).items[0]?.groupId
    ).toBeNull()
    const sources = new FinanceSourcesController(session)
    const request = { ...original, id: randomUUID(), source: { name: 'Studio' } }
    const saved = await operations.create('a', request, false, true)
    const sourceId = saved.source!.id
    const contact = {
      name: 'Studio A',
      favorite: true,
      contact: 'Test',
      phone: null,
      email: 'test@example.test',
      telegram: null,
      note: null,
      merchantId: null,
    }
    await sources.edit(
      'a',
      { id: sourceId },
      { ...contact, expectedName: 'Studio', expectedOperations: 1, expectedMerchantId: null }
    )
    expect((await operations.create('a', request, false, true)).source).toEqual({
      id: sourceId,
      name: contact.name,
    })
    expect((await operations.create('a', request)).source).toBeUndefined()
    expect((await sources.list('a', { query: 'studio' })).items).toEqual([
      { id: sourceId, name: contact.name, favorite: true, archived: false },
    ])
    const edit = {
      name: contact.name,
      merchantId: null,
      expectedName: contact.name,
      expectedOperations: 1,
      expectedMerchantId: null,
    }
    await sources.edit('a', { id: sourceId }, { ...edit, phone: '+44 20 0000 0000' })
    await sources.edit('a', { id: sourceId }, { ...edit, note: 'Updated' })
    expect(await sources.detail('a', { id: sourceId })).toMatchObject({
      email: contact.email,
      phone: '+44 20 0000 0000',
      favorite: true,
      note: 'Updated',
    })
    await expect(sources.detail('b', { id: sourceId })).rejects.toMatchObject({ status: 404 })
    await expect(
      operations.create('b', { ...request, accountId: null, source: { id: sourceId } })
    ).rejects.toMatchObject({ status: 409 })
    expect((await reports.totals('a', { query: 'Studio A' })).count).toBe(1)
    for (const name of ['Pay A', 'Pay B', 'Pay C'])
      await catalog.createEntry('a', { kind: 'merchant', name })
    const payees = (await catalog.search('a', { kind: 'merchant', query: 'Pay' })).items
    const payee = (name: string) => payees.find((item) => item.name === name)!.id
    await sources.edit(
      'a',
      { id: sourceId },
      {
        ...contact,
        email: null,
        merchantId: payee('Pay A'),
        expectedName: contact.name,
        expectedOperations: 1,
        expectedMerchantId: null,
      }
    )
    const merge = (from: string, to: string) =>
      catalog.editEntry('a', {
        id: payee(from),
        rename: {
          group: 'merchant',
          from,
          to,
          expected: { operations: 0, destination: to, merge: true },
        },
      })
    await merge('Pay A', 'Pay B')
    expect(await sources.detail('a', { id: sourceId })).toMatchObject({
      name: contact.name,
      email: null,
      merchant: { id: payee('Pay B') },
    })
    await sources.create('a', { ...contact, name: 'Other source', merchantId: payee('Pay C') })
    await expect(merge('Pay B', 'Pay C')).rejects.toMatchObject({ status: 409 })
    expect((await sources.detail('a', { id: sourceId })).merchant?.id).toBe(payee('Pay B'))
    await sources.edit('a', { id: sourceId }, { archived: true })
    await expect(
      operations.create('a', { ...original, id: randomUUID(), source: { id: sourceId } })
    ).rejects.toMatchObject({ status: 409 })
    expect((await operations.update('a', saved.id, fields, false, true)).source?.id).toBe(sourceId)
    expect(
      (await operations.update('a', saved.id, { ...fields, source: null }, false, true)).source
    ).toBeUndefined()
    const balances = new FinanceBalancesService(session)
    await balances.saveSnapshot('a', {
      id: randomUUID(),
      capturedAt: original.occurredAt,
      note: null,
      balances: [{ accountId, amountMinor: -100 }],
    })
    const history = await balances.list('a')
    await db.query(sql('20261213130000_finance_accounts'))
    await db.query(sql('20261213142000_finance_favorite_account'))
    await db.query(sql('20261213163000_finance_account_total'))
    const beforeFreeMoney = await db.query(
      'SELECT to_jsonb(a) AS row FROM finance.accounts a WHERE id = $1',
      [accountId]
    )
    await db.query(sql('20261223120000_finance_free_money'))
    const afterFreeMoney = await db.query(
      'SELECT to_jsonb(a) AS row FROM finance.accounts a WHERE id = $1',
      [accountId]
    )
    expect(afterFreeMoney.rows).toEqual([
      { row: { ...beforeFreeMoney.rows[0].row, freeMoneyOverride: null } },
    ])
    expect(await balances.list('a')).toEqual(history)
    const directory = await balances.directory('a')
    const legacy = directory.accounts[0]!
    expect(legacy).toMatchObject({
      id: accountId,
      accountType: 'other',
      favorite: false,
      includeInTotal: true,
      allowExpense: true,
      allowIncome: true,
    })
    const group = { id: randomUUID(), name: 'Home' }
    const grouped = await balances.directory('a', {
      revision: directory.revision,
      change: { group },
    })
    const copy = { ...legacy, id: randomUUID(), name: 'CASH' }
    await expect(
      balances.directory('a', { revision: grouped.revision, change: { account: copy } })
    ).rejects.toMatchObject({ status: 409 })
    const added = await balances.directory('a', {
      revision: grouped.revision,
      change: { account: { ...copy, groupId: group.id, favorite: true, includeInTotal: false } },
    })
    await expect(
      balances.directory('a', { revision: grouped.revision, change: { account: legacy } })
    ).rejects.toMatchObject({ status: 409 })
    const sorted = await balances.directory('a', {
      revision: added.revision,
      change: { groups: [null, group.id], accounts: [legacy.id, copy.id] },
    })
    expect(sorted.accounts.map((item) => item.id)).toEqual([legacy.id, copy.id])
    expect(sorted.accounts.map((item) => item.favorite)).toEqual([false, true])
    const compare = new FinanceComparisonService(session)
    const start = history.snapshots[0]!
    const point = (capturedAt: string, amountMinor: number) =>
      balances.saveSnapshot('a', {
        id: randomUUID(),
        capturedAt,
        note: null,
        balances: [
          { accountId, amountMinor },
          { accountId: copy.id, amountMinor: 40000 },
        ],
      })
    const middle = await point('2026-03-01T10:00:00.001Z', 100)
    const end = await point('2026-03-01T10:00:00.002Z', 0)
    for (const [id, when] of [
      [copy.id, middle],
      [null, middle],
      [accountId, end],
    ] as const) {
      await operations.create('a', {
        ...original,
        id: randomUUID(),
        category: null,
        needsReview: true,
        merchant: null,
        occurredAt: when.capturedAt,
        accountId: id,
        amountMinor: 100,
        kind: id === accountId ? 'expense' : 'income',
      })
    }
    const bounds = { after: start.capturedAt, through: end.capturedAt }
    const scope = { ...bounds, reconciliation: 'true' as const }
    expect((await reports.totals('a', bounds)).count).toBe(3)
    expect(await reports.totals('a', scope)).toMatchObject({
      income: '100',
      expense: '100',
      count: 2,
    })
    expect((await reports.monthly('a', scope)).months).toEqual([
      { month: '2026-03', income: '100', expense: '100', count: 2 },
    ])
    expect(await compare.compare('a', start.id, end.id)).not.toHaveProperty('intervals')
    expect(await compare.compare('a', start.id, end.id, true)).toMatchObject({
      operationCount: 2,
      differenceMinor: '100',
      changeMinor: '100',
      intervals: [{ differenceMinor: '100' }, { differenceMinor: '0' }],
    })
    await expect(compare.compare('b', start.id, end.id)).rejects.toMatchObject({ status: 404 })
    expect(sorted.snapshots).toEqual(history.snapshots)
    expect((await balances.directory('b')).accounts).toEqual([])
    expect(
      await prisma.financeOperation.count({ where: { ownerId: 'a', accountId } })
    ).toBeGreaterThan(0)
  } finally {
    await prisma.$disconnect()
    await db.end()
    await container.stop()
  }
}, 120000)
