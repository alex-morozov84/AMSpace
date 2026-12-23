import { randomUUID } from 'node:crypto'

import { JwtService } from '@nestjs/jwt'
import request from 'supertest'

import { OrganizationSetupOperations } from '../src/core/organizations/organization-setup-operations'
import { portalRoleId } from '../src/core/organizations/portal-access.service'
import { setupPortalRoles } from '../src/core/organizations/portal-setup'

import { signInFixtureAccount } from './account-fixture'
import { type E2ETestContext, seedSystemRoles, setupE2ETest, teardownE2ETest } from './helpers'

const operations = '/finance/operations'
const report = operations + '/income-report'
const catalog = '/finance/catalog'
const scope = {
  after: '2026-01-01T00:00:00.000+03:00',
  through: '2026-06-15T18:00:00.000+03:00',
  accountScope: 'reconciliation',
}
const march = '2026-03-12T10:00:00.000+03:00'
const receipt = 'https://example.test/receipt'

describe('Finance income report (e2e)', () => {
  let context: E2ETestContext
  let token: string
  let ownerId: string
  let organizationId: string
  const get = (path: string, credential = token) =>
    request(context.app.getHttpServer()).get(path).auth(credential, { type: 'bearer' })
  const put = (path: string) =>
    request(context.app.getHttpServer()).put(path).auth(token, { type: 'bearer' })
  const patchEntry = (body: object) =>
    request(context.app.getHttpServer())
      .patch(catalog + '/entries')
      .auth(token, { type: 'bearer' })
      .send(body)

  async function signIn(email: string) {
    const response = await signInFixtureAccount(context.app, { email, password: 'StrongP@ss123' })
    const accessToken: string = response.body.accessToken
    return { accessToken, id: context.app.get(JwtService).verify(accessToken).sub as string }
  }

  beforeAll(async () => {
    context = await setupE2ETest()
    const db = context.prisma
    await seedSystemRoles(db)
    const owner = await signIn('finance-report-owner@example.test')
    token = owner.accessToken
    ownerId = owner.id
    await db.user.update({ where: { id: ownerId }, data: { emailVerified: true } })
    await new OrganizationSetupOperations(db, false).bootstrap({
      name: 'Report test',
      slug: 'report-test',
      adminUserId: ownerId,
    })
    organizationId = (await db.organizationBootstrapResult.findFirstOrThrow()).organizationId
    await setupPortalRoles(db, organizationId, ownerId)
  }, 120000)

  afterAll(async () => {
    await teardownE2ETest(context)
  }, 120000)

  async function group(name: string, owner = ownerId) {
    return context.prisma.financeCategoryGroup.create({
      data: { ownerId: owner, id: randomUUID(), kind: 'income', name, nameKey: name.toLowerCase() },
    })
  }

  async function choice(value: string, kind: 'income' | 'expense', groupId?: string) {
    return context.prisma.financeCatalogChoice.create({
      data: { ownerId, group: kind, groupId, value, nameKey: value.toLowerCase() },
    })
  }

  function link(
    expenseCategoryId: string,
    target: object | null,
    expectedTarget: object | null = null
  ) {
    return put(catalog + '/deduction-links').send({
      expenseCategoryId,
      target,
      expectedTarget,
      acknowledgeRecalculation: true,
    })
  }

  function payment(
    category: string,
    occurredAt: string,
    amountMinor: number,
    kind: 'income' | 'expense' = 'income'
  ) {
    return {
      ownerId,
      id: randomUUID(),
      kind,
      category,
      occurredAt: new Date(occurredAt),
      amountMinor,
      currency: 'RUB',
      needsReview: false,
    }
  }

  async function seedReport() {
    const db = context.prisma
    const freelance = await group('Projects')
    const north = await choice('North', 'income', freelance.id)
    const south = await choice('South', 'income', freelance.id)
    const overhead = await choice('Tax withholding', 'expense')
    const foreign = await group('Salary')
    await choice('Salary', 'income', foreign.id)
    await db.financeCatalogChoice.createMany({
      data: Array.from({ length: 104 }, (_, i) => ({
        ownerId,
        group: 'income',
        groupId: freelance.id,
        value: 'A' + i,
        nameKey: 'a' + i,
      })),
    })
    const excluded = randomUUID()
    await db.financeAccount.create({
      data: { ownerId, id: excluded, name: 'Excluded', nameKey: 'excluded', includeInTotal: false },
    })
    const withReceipt = payment('SOUTH', march, 9_000_000)
    const sameInstant = Array.from({ length: 100 }, () => payment('South', march, 20_000))
    await db.financeOperation.createMany({
      data: [
        payment('North', scope.after, 999),
        payment('North', '2026-01-31T23:59:59.999+03:00', 12_000_000),
        payment('North', '2026-02-01T00:00:00.000+03:00', 12_000_000),
        { ...withReceipt, receiptLinks: [receipt] },
        ...sameInstant,
        payment('South', '2026-03-24T11:00:00.000+03:00', 1_000_000),
        { ...payment('South', march, 999), accountId: excluded },
        { ...payment('Tax withholding', march, 500, 'expense'), accountId: excluded },
        payment('Tax withholding', '2026-04-04T11:00:00.000+03:00', 3_600_000, 'expense'),
        payment('Salary', scope.through, 500_000),
        payment('North', '2026-06-15T18:00:00.001+03:00', 999),
      ],
    })
    await link(overhead.id, { kind: 'group', id: freelance.id }).expect(200)
    return { freelance, north, south, foreign, withReceipt }
  }

  async function verifyMarchPages(
    query: typeof scope & { groupId: string; categoryId: string },
    receiptId: string
  ) {
    const details = report + '/operations'
    const first = await get(details)
      .query({ ...query, month: '2026-03' })
      .expect(200)
    const next = first.body.next
    expect(next.occurredAt).toBe(new Date(march).toISOString())
    const last = await get(details)
      .query({
        ...query,
        month: '2026-03',
        before: next.occurredAt,
        beforeId: next.id,
      })
      .expect(200)
    expect(last.body.next).toBeNull()
    const rows: { id: string; amountMinor: number; receiptLinks?: string[] }[] = [
      ...first.body.items,
      ...last.body.items,
    ]
    expect(rows).toHaveLength(102)
    expect(new Set(rows.map(({ id }) => id)).size).toBe(102)
    expect(rows.reduce((total, row) => total + row.amountMinor, 0)).toBe(12_000_000)
    expect(rows.find(({ id }) => id === receiptId)?.receiptLinks).toEqual([receipt])
  }

  it('uses the same scope for totals and cursor pages and leaves cash flow unchanged', async () => {
    const { freelance, north, south, foreign, withReceipt } = await seedReport()
    const query = { ...scope, groupId: freelance.id }
    const group1 = await get(report).query(query).expect(200)
    expect(group1.headers['cache-control']).toBe('private, no-store')
    expect(group1.body.categories).toHaveLength(106)
    expect(group1.body.monthCount).toBe(6)
    expect(group1.body.months.map((row: { grossMinor: string }) => row.grossMinor)).toEqual([
      '12000000',
      '12000000',
      '12000000',
      '0',
      '0',
      '0',
    ])
    expect(group1.body.totals).toMatchObject({
      grossMinor: '36000000',
      netMinor: '32400000',
      averageNetMinor: '5400000',
    })
    const projectQuery = { ...query, categoryId: south.id }
    const project1 = await get(report).query(projectQuery).expect(200)
    expect(project1.body.allocation).toEqual({
      calculated: true,
      groupGrossMinor: '36000000',
      groupDeductionMinor: '3600000',
      shareMinor: '1200000',
    })
    expect(project1.body.totals.averageNetMinor).toBe('1800000')
    await verifyMarchPages(projectQuery, withReceipt.id)

    const salary = await get(report)
      .query({ ...scope, groupId: foreign.id })
      .expect(200)
    expect(salary.body.totals.grossMinor).toBe('500000')
    const combined = { ...scope, groupIds: foreign.id, categoryIds: south.id }
    expect((await get(report).query(combined).expect(200)).body.totals).toMatchObject({
      grossMinor: '12500000',
      groupDeductionMinor: '1200000',
      netMinor: '11300000',
    })
    expect((await get(report).query(scope).expect(200)).body.totals.netMinor).toBe('32900000')
    const withoutSouth = { ...scope, groupIds: freelance.id, excludedCategoryIds: south.id }
    expect((await get(report).query(withoutSouth).expect(200)).body.totals.netMinor).toBe(
      '21600000'
    )
    expect(
      (
        await get(report + '/operations')
          .query({ ...withoutSouth, month: '2026-03' })
          .expect(200)
      ).body
    ).toEqual({ items: [], next: null })
    expect(
      (
        await get(report + '/operations')
          .query({ ...scope, categoryIds: north.id, month: '2026-02' })
          .expect(200)
      ).body.items
    ).toHaveLength(1)
    const all = await get(report)
      .query({ ...query, accountScope: 'all' })
      .expect(200)
    expect(all.body.totals).toMatchObject({
      grossMinor: '36000999',
      groupDeductionMinor: '3600500',
    })
    const april = await get(report)
      .query({
        ...query,
        after: '2026-04-01T00:00:00.000+03:00',
        through: '2026-04-30T23:59:59.999+03:00',
      })
      .expect(200)
    expect(april.body.totals).toMatchObject({
      grossMinor: '0',
      groupDeductionMinor: '3600000',
      unallocatedDeductionMinor: '3600000',
      netMinor: '-3600000',
    })

    const cash = () =>
      get(operations + '/totals')
        .query({ after: scope.after, through: scope.through, reconciliation: 'true' })
        .expect(200)
    const cash1 = await cash()
    expect(cash1.body.expense).toBe('3600000')
    await context.prisma.financeOperation.updateMany({
      where: { ownerId, OR: [{ category: 'South', accountId: null }, { id: withReceipt.id }] },
      data: { amountMinor: { multiply: 2 } },
    })
    const group2 = await get(report).query(query).expect(200)
    expect(group2.body.totals).toMatchObject({
      grossMinor: '48000000',
      netMinor: '44400000',
      averageNetMinor: '7400000',
    })
    const project2 = await get(report).query(projectQuery).expect(200)
    expect(project2.body.allocation.shareMinor).toBe('1800000')
    expect(project2.body.totals.averageNetMinor).toBe('3700000')
    expect((await cash()).body).toMatchObject({ expense: '3600000', count: cash1.body.count })
    await get(report)
      .query({ ...query, through: '2037-01-01T00:00:00.000Z' })
      .expect(400)
  })

  it('selects projects by catalog membership even when the period has no receipts', async () => {
    const db = context.prisma
    const projects = await group('2025 Projects')
    const north = await choice('2025 North', 'income', projects.id)
    const south = await choice('2025 South', 'income', projects.id)
    const expense = await choice('2025 Overhead', 'expense')
    const direct = await choice('2025 Direct North', 'expense')
    await link(expense.id, { kind: 'group', id: projects.id }).expect(200)
    await link(direct.id, { kind: 'category', id: north.id }).expect(200)
    await db.financeOperation.createMany({
      data: [
        payment(north.value, '2025-01-15T12:00:00+03:00', 24_000_000),
        payment(south.value, '2025-03-15T12:00:00+03:00', 12_000_000),
        payment(expense.value, '2025-04-04T12:00:00+03:00', 3_600_000, 'expense'),
      ],
    })
    const period = {
      after: '2025-04-01T00:00:00.000+03:00',
      through: '2025-04-30T23:59:59.999+03:00',
      accountScope: 'reconciliation',
    }
    const entire = { groupIds: projects.id }
    const directSouth = { categoryIds: south.id }
    const minusNorth = { ...entire, excludedCategoryIds: north.id }
    async function read(selection: object, range = period) {
      return (
        await get(report)
          .query({ ...range, ...selection })
          .expect(200)
      ).body
    }
    expect((await read(entire)).totals).toMatchObject({
      netMinor: '-3600000',
      unallocatedDeductionMinor: '3600000',
    })
    expect((await read(minusNorth)).totals.netMinor).toBe('0')
    expect((await read(directSouth)).totals.netMinor).toBe('0')
    await db.financeOperation.create({
      data: payment(direct.value, '2025-04-08T12:00:00+03:00', 10_000, 'expense'),
    })
    expect((await read(entire)).totals).toMatchObject({
      directDeductionMinor: '10000',
      groupDeductionMinor: '3600000',
      unallocatedDeductionMinor: '3600000',
      netMinor: '-3610000',
    })
    const afterDirectExpense = await read(minusNorth)
    expect(afterDirectExpense.totals).toEqual((await read(directSouth)).totals)
    expect(afterDirectExpense.totals).toMatchObject({
      directDeductionMinor: '0',
      groupDeductionMinor: '0',
      netMinor: '0',
    })
    const halfYear = {
      ...period,
      after: '2025-01-01T00:00:00.000+03:00',
      through: '2025-06-30T23:59:59.999+03:00',
    }
    const expected = {
      calculated: true,
      groupGrossMinor: '36000000',
      groupDeductionMinor: '3600000',
      shareMinor: '1200000',
    }
    for (const filters of [
      { categoryId: south.id },
      { excludedCategoryIds: north.id },
      { groupId: projects.id, groupIds: projects.id },
      { groupId: projects.id, excludedCategoryIds: north.id },
      { categoryIds: Array(111).fill(south.id).join(',') },
    ]) {
      await get(report)
        .query({ ...halfYear, ...filters })
        .expect(400)
    }
    expect(
      (await read({ categoryIds: Array(110).fill(south.id).join(',') }, halfYear)).allocation
    ).toEqual(expected)
    const explicitNorth = await read(
      {
        ...entire,
        excludedCategoryIds: north.id,
        categoryIds: north.id,
      },
      halfYear
    )
    expect(explicitNorth.allocation).toBeNull()
    expect(explicitNorth.totals.netMinor).toBe('32390000')
    const southOnly = await read(directSouth, halfYear)
    expect(southOnly.totals.netMinor).toBe('10800000')
    expect(
      (await read({ groupId: projects.id, categoryId: south.id }, halfYear)).allocation
    ).toEqual(expected)
    expect(southOnly.allocation).toEqual(expected)
    expect(await read(minusNorth, halfYear)).toMatchObject({
      totals: southOnly.totals,
      allocation: expected,
    })
    const leaves = await read({ categoryIds: [north.id, south.id].join(',') }, halfYear)
    expect(leaves.allocation).toBeNull()
    expect(leaves.allocationByGroup).toEqual([
      {
        ...expected,
        shareMinor: '3600000',
        groupId: projects.id,
        groupName: projects.name,
        selectedGrossMinor: '36000000',
      },
    ])
    const secondGroup = await group('2025 Salary')
    const combined = await read({ ...directSouth, groupIds: secondGroup.id }, halfYear)
    expect(combined.allocation).toBeNull()
    expect(combined.allocationByGroup).toEqual([
      {
        ...expected,
        groupId: projects.id,
        groupName: projects.name,
        selectedGrossMinor: '12000000',
      },
    ])

    await patchEntry({ id: north.id, archived: true }).expect(204)
    const getProjects = (filters: object) =>
      get(catalog + '/entries')
        .query({ kind: 'income', groupId: projects.id, ...filters })
        .expect(200)
    const filters = { query: '2025 North' }
    expect((await getProjects(filters)).body.items).toEqual([])
    const search = await getProjects({ ...filters, archived: 'all' })
    expect(search.body.items).toMatchObject([{ id: north.id, archived: true }])
    expect(
      (await read({ ...entire, excludedCategoryIds: south.id }, halfYear)).totals.netMinor
    ).toBe('21590000')
    await db.financeCatalogChoice.createMany({
      data: Array.from({ length: 30 }, (_, index) => ({
        ownerId,
        group: 'income',
        groupId: projects.id,
        value: '2025 A' + index,
        nameKey: '2025 a' + index,
      })),
    })
    const first = await getProjects({ archived: 'all' })
    expect(first.body.items).toHaveLength(30)
    expect(first.body.next).toBeTruthy()
    const next = await getProjects({ archived: 'all', after: first.body.next })
    expect(next.body.items).toMatchObject([
      { id: north.id, archived: true },
      { id: south.id, archived: false },
    ])
  })

  it('honors the exact Moscow reconciliation end in totals and pages', async () => {
    const category = await choice('2025 Cutoff', 'income')
    const boundary = payment(category.value, '2025-06-15T18:00:00.000+03:00', 100)
    const evening = payment(category.value, '2025-06-15T19:00:00.000+03:00', 200)
    await context.prisma.financeOperation.createMany({ data: [boundary, evening] })
    const query = {
      ...scope,
      after: '2025-06-14T23:59:59.999+03:00',
      through: '2025-06-15T18:00:00.000+03:00',
      categoryIds: category.id,
    }
    const wholeDay = { ...query, through: '2025-06-15T23:59:59.999+03:00' }
    for (const [filters, amount, ids] of [
      [query, '100', [boundary.id]],
      [wholeDay, '300', [evening.id, boundary.id]],
    ] as const) {
      expect((await get(report).query(filters).expect(200)).body.totals.grossMinor).toBe(amount)
      expect((await get(report).query(filters).expect(200)).body.allocation).toBeNull()
      const page = await get(report + '/operations')
        .query({ ...filters, month: '2025-06' })
        .expect(200)
      expect(page.body.items.map(({ id }: { id: string }) => id)).toEqual(ids)
    }
  })

  it('reconciles all income with cash using a pending operation and an ordinary expense', async () => {
    const known = await choice('Other earnings', 'income')
    const at = '2024-03-12T10:00:00.000+03:00'
    const range = {
      after: '2024-03-01T00:00:00.000+03:00',
      through: '2024-03-31T23:59:59.999+03:00',
    }
    const pending = payment('Pending earnings', at, 1200)
    await context.prisma.financeOperation.createMany({
      data: [payment(known.value, at, 10000), payment('Ordinary expense', at, 2000, 'expense')],
    })
    await request(context.app.getHttpServer())
      .post(operations)
      .auth(token, { type: 'bearer' })
      .send({
        id: pending.id,
        kind: 'income',
        amountMinor: pending.amountMinor,
        currency: 'RUB',
        occurredAt: at,
        category: null,
        merchant: null,
        description: null,
        note: null,
        needsReview: false,
      })
      .expect(201)
      .expect(({ body }) => expect(body.needsReview).toBe(true))
    const { body } = await get(report)
      .query({ ...range, accountScope: 'all' })
      .expect(200)
    expect(body.totals.netMinor).toBe('10000')
    expect(body.cashFlowDifference).toEqual({
      pendingIncomeMinor: '1200',
      otherExpenseMinor: '2000',
    })
    const cash = await get(operations + '/totals')
      .query(range)
      .expect(200)
    expect(BigInt(cash.body.income) - BigInt(cash.body.expense)).toBe(9200n)
    const listed = await get(report + '/operations')
      .query({ ...range, month: '2024-03', accountScope: 'all' })
      .expect(200)
    expect(listed.body.items.map(({ category }: { category: string }) => category)).toEqual([
      known.value,
    ])
    await request(context.app.getHttpServer())
      .patch(operations + '/' + pending.id)
      .auth(token, { type: 'bearer' })
      .send({
        kind: 'income',
        amountMinor: pending.amountMinor,
        currency: 'RUB',
        occurredAt: at,
        category: known.value,
        merchant: null,
        description: null,
        note: null,
        needsReview: false,
      })
      .expect(200)
    const resolved = await get(report)
      .query({ ...range, accountScope: 'all' })
      .expect(200)
    expect(resolved.body.totals.netMinor).toBe('11200')
    expect(resolved.body.cashFlowDifference.pendingIncomeMinor).toBe('0')
  })

  it('retains the available funds override across account types and allows clearing it', async () => {
    const directory = '/finance/balances/directory'
    const id = randomUUID()
    await context.prisma.financeAccount.create({
      data: { id, ownerId, name: 'Capital test', nameKey: 'capital test', accountType: 'deposit' },
    })
    const { body } = await get(directory).expect(200)
    const account = body.accounts.find((item: { id: string }) => item.id === id)
    expect(account.freeMoneyOverride).toBeNull()

    const save = async (revision: string, value: object) =>
      (
        await put(directory)
          .send({ revision, change: { account: value } })
          .expect(200)
      ).body

    const manual = await save(body.revision, { ...account, freeMoneyOverride: true })
    const { freeMoneyOverride, ...olderClient } = manual.accounts.find(
      (item: { id: string }) => item.id === id
    )
    expect(freeMoneyOverride).toBe(true)
    const changed = await save(manual.revision, { ...olderClient, accountType: 'investment' })
    expect(changed.accounts.find((item: { id: string }) => item.id === id)).toMatchObject({
      accountType: 'investment',
      freeMoneyOverride: true,
    })
    const reset = await save(changed.revision, {
      ...olderClient,
      accountType: 'investment',
      freeMoneyOverride: null,
    })
    expect(
      reset.accounts.find((item: { id: string }) => item.id === id).freeMoneyOverride
    ).toBeNull()
  })

  it('recalculates earlier reports after a category moves without rewriting payments', async () => {
    const db = context.prisma
    const original = await group('Previous projects')
    const destination = await group('New projects')
    const project = await choice('Transferred project', 'income', original.id)
    const remaining = await choice('Retained project', 'income', original.id)
    const peer = await choice('Existing project', 'income', destination.id)
    const direct = await choice('Direct project tax', 'expense')
    const common = await choice('Original group tax', 'expense')
    const rows = [
      payment(project.value, march, 3000),
      payment(remaining.value, march, 1000),
      payment(peer.value, march, 2000),
      payment(direct.value, march, 200, 'expense'),
      payment(common.value, march, 400, 'expense'),
    ]
    await db.financeOperation.createMany({ data: rows })
    await link(direct.id, { kind: 'category', id: project.id }).expect(200)
    await link(common.id, { kind: 'group', id: original.id }).expect(200)

    const snapshot = () =>
      db.financeOperation.findMany({
        where: { ownerId, id: { in: rows.map(({ id }) => id) } },
        orderBy: { id: 'asc' },
      })
    const before = await snapshot()
    const summary = (groupId: string, categoryId?: string) =>
      get(report)
        .query({ ...scope, groupId, ...(categoryId && { categoryId }) })
        .expect(200)

    expect((await summary(original.id)).body.totals).toMatchObject({
      grossMinor: '4000',
      directDeductionMinor: '200',
      groupDeductionMinor: '400',
      netMinor: '3400',
    })
    expect((await summary(original.id, project.id)).body.totals).toMatchObject({
      grossMinor: '3000',
      directDeductionMinor: '200',
      groupDeductionMinor: '300',
      netMinor: '2500',
    })
    expect((await summary(destination.id)).body.totals.netMinor).toBe('2000')

    await patchEntry({ id: project.id, groupId: destination.id }).expect(204)

    expect((await summary(original.id)).body.totals).toMatchObject({
      grossMinor: '1000',
      directDeductionMinor: '0',
      groupDeductionMinor: '400',
      netMinor: '600',
    })
    expect((await summary(destination.id)).body.totals).toMatchObject({
      grossMinor: '5000',
      directDeductionMinor: '200',
      groupDeductionMinor: '0',
      netMinor: '4800',
    })
    expect((await summary(destination.id, project.id)).body.totals).toMatchObject({
      grossMinor: '3000',
      directDeductionMinor: '200',
      groupDeductionMinor: '0',
      netMinor: '2800',
    })
    await get(report)
      .query({ ...scope, groupId: original.id, categoryId: project.id })
      .expect(404)
    expect(await snapshot()).toEqual(before)
  })

  it('isolates ownership, preserves renames and archives, and rejects stale or destructive link edits', async () => {
    const db = context.prisma
    const foreign = await signIn('finance-report-guest@example.test')
    const outsiderGroup = await group('Private', foreign.id)
    const local = await group('Local')
    const a = await choice('One', 'income', local.id)
    const b = await choice('Two', 'income', local.id)
    const expense = await choice('Tax', 'expense')
    const query = { ...scope, groupId: local.id }
    const target = { kind: 'group', id: local.id }
    const direct = { kind: 'category', id: a.id }

    await get(report, foreign.accessToken).query(query).expect(403)
    const member = await db.orgMember.create({ data: { userId: foreign.id, organizationId } })
    const roleId = portalRoleId(organizationId, 'finance')
    await db.memberRole.create({ data: { memberId: member.id, roleId } })
    await get(report, foreign.accessToken).query(query).expect(404)
    await get(report + '/operations', foreign.accessToken)
      .query({ ...query, month: '2026-03' })
      .expect(404)
    await link(expense.id, { kind: 'group', id: outsiderGroup.id }).expect(404)
    await get(report)
      .query({ ...query, categoryId: expense.id })
      .expect(404)

    await link(expense.id, target).expect(200)
    await link(expense.id, target).expect(200)
    await link(expense.id, direct).expect(409)
    await link(expense.id, direct, target).expect(200)
    await get(catalog + '/deduction-links', foreign.accessToken).expect(200, { items: [] })
    const rename = {
      group: 'income',
      from: 'One',
      to: 'Uno',
      expected: {
        operations: 0,
        destination: 'Uno',
        merge: false,
        destinationGroup: 'Local',
      },
    }
    await put(catalog + '/rename')
      .send(rename)
      .expect(200)
    const merge = {
      ...rename,
      from: 'Uno',
      to: 'Two',
      expected: {
        ...rename.expected,
        destination: 'Two',
        merge: true,
      },
    }
    await put(catalog + '/rename')
      .send(merge)
      .expect(409)
    await patchEntry({ id: a.id, rename: merge }).expect(409)
    await patchEntry({ id: a.id, archived: true }).expect(204)
    const links = await get(catalog + '/deduction-links').expect(200)
    expect(
      links.body.items.filter(
        (item: { expenseCategoryId: string }) => item.expenseCategoryId === expense.id
      )
    ).toEqual([
      {
        expenseCategoryId: expense.id,
        target: direct,
        targetName: 'Uno',
        targetGroupName: 'Local',
      },
    ])
    await get(report)
      .query({ ...query, categoryId: a.id })
      .expect(200)
    await link(expense.id, target, direct).expect(200)
    await link(expense.id, direct, target).expect(409)
    const removeGroup = () =>
      request(context.app.getHttpServer())
        .delete(catalog + '/groups')
        .auth(token, { type: 'bearer' })
        .query({ id: local.id, kind: 'income' })
    await removeGroup().expect(409)
    const other = { kind: 'category', id: b.id }
    await link(expense.id, other, target).expect(200)
    await link(expense.id, null, other).expect(200)
    const competingWrites = await Promise.all([link(expense.id, target), link(expense.id, other)])
    expect(competingWrites.map(({ status }) => status).sort()).toEqual([200, 409])
    const winner = competingWrites.find(({ status }) => status === 200)!.body.target
    const saved = await get(catalog + '/deduction-links').expect(200)
    expect(
      saved.body.items.filter(
        (item: { expenseCategoryId: string }) => item.expenseCategoryId === expense.id
      )
    ).toEqual([
      {
        expenseCategoryId: expense.id,
        target: winner,
        ...(winner.kind === 'group'
          ? { targetName: 'Local' }
          : { targetName: 'Two', targetGroupName: 'Local' }),
      },
    ])
    await link(expense.id, null, winner).expect(200)
    await removeGroup().expect(204)

    await db.memberRole.deleteMany({ where: { memberId: member.id, roleId } })
    await get(report, foreign.accessToken)
      .query({ ...scope, groupId: outsiderGroup.id })
      .expect(403)
    await get(catalog + '/deduction-links', foreign.accessToken).expect(403)
  })
})
