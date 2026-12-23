import { URLSearchParams } from 'node:url'

import { reportDemoReceipt } from './amspace-finance-report-receipt.mjs'

const id = (index) => '7f023000-3147-4974-a203-' + String(index).padStart(12, '0')
const after = '2026-01-01T00:00:00.000+03:00'
const through = '2026-06-15T18:00:00.000+03:00'
const included = id(1)
const excluded = id(2)
const freelance = id(3)
const salary = id(4)
const receiptPath = 'operations/' + id(13) + '/attachments/' + id(22)

function samples(dataset) {
  const multiplier = dataset === 2 ? 2 : 1
  return [
    [11, 'Север', '2026-01-31T23:59:59.999+03:00', 12000000, included],
    [12, 'Север', '2026-02-01T00:00:00.000+03:00', 12000000, null],
    [13, 'Юг', '2026-03-12T10:00:00.000+03:00', 9000000 * multiplier, included],
    [14, 'Юг', '2026-03-24T11:00:00.000+03:00', 3000000 * multiplier, null],
    [15, 'Общий вычет', '2026-04-04T11:00:00.000+03:00', 3600000, included, 'expense'],
    [16, 'Север', after, 100000, included],
    [17, 'Оклад', through, 15000000, included],
    [18, 'Север', '2026-06-15T18:00:00.001+03:00', 200000, included],
    [19, 'Север', '2026-02-08T11:00:00.000+03:00', 300000, excluded],
    [20, 'Покупка', '2026-04-05T11:00:00.000+03:00', 100000, excluded, 'expense'],
  ]
}

async function ensureAccount(api, accountId, name, includeInTotal) {
  const directory = await api('balances/directory')
  if (directory.accounts.some((account) => account.id === accountId)) return
  await api('balances/directory', 'PUT', {
    revision: directory.revision,
    change: {
      account: {
        id: accountId,
        name,
        includeInTotal,
        accountType: 'cash',
        archived: false,
        allowIncome: true,
        allowExpense: true,
        details: {},
      },
    },
  })
}

async function writePayments(api, dataset) {
  let payer
  for (const [index, category, occurredAt, amountMinor, accountId, kind = 'income'] of samples(
    dataset
  )) {
    const source =
      index === 11
        ? { name: 'Студия Маяк' }
        : [12, 13, 14].includes(index)
          ? { id: payer }
          : undefined
    const saved = await api('operations?includeSource=true', 'POST', {
      id: id(index),
      category,
      kind,
      occurredAt,
      amountMinor,
      accountId,
      source,
      currency: 'RUB',
      merchant: null,
      description: null,
      note: null,
      needsReview: false,
      catalogCategory: true,
    })
    if (index === 11) payer = saved.source.id
  }
}

async function category(api, kind, name) {
  const { items } = await api('catalog/entries?' + new URLSearchParams({ kind, query: name }))
  const entry = items.find((item) => item.name === name)
  if (!entry) throw new Error('Missing report sample category: ' + name)
  return entry.id
}

export async function seedFinanceReport(api, dataset) {
  await ensureAccount(api, included, 'Основной', true)
  await ensureAccount(api, excluded, 'Вне сверки', false)
  await writePayments(api, dataset)
  for (const [groupId, name, names] of [
    [freelance, 'Фриланс', ['Север', 'Юг']],
    [salary, 'Зарплата', ['Оклад']],
  ]) {
    await api('catalog/groups', 'PUT', { id: groupId, name, kind: 'income' })
    for (const name of names) {
      await api('catalog/entries', 'PATCH', { id: await category(api, 'income', name), groupId })
    }
  }
  await api('catalog/deduction-links', 'PUT', {
    expenseCategoryId: await category(api, 'expense', 'Общий вычет'),
    expectedTarget: null,
    target: { kind: 'group', id: freelance },
    acknowledgeRecalculation: true,
  })
  const file = reportDemoReceipt(samples(dataset).find(([index]) => index === 13)[3])
  await api(receiptPath, 'PUT', undefined, file)
  for (const [index, capturedAt, amountMinor] of [
    [5, after, 0],
    [6, through, 47400000 + (dataset === 2 ? 12000000 : 0)],
  ]) {
    await api('balances/snapshot', 'PUT', {
      id: id(index),
      capturedAt,
      note: null,
      balances: [{ accountId: included, amountMinor }],
    })
  }
}

export const reportSample = { after, through, freelance, salary, receiptPath }
