import assert from 'node:assert/strict'
import { URLSearchParams } from 'node:url'

import { reportSample } from './amspace-finance-report-samples.mjs'

const report = 'operations/income-report'
const filename = 'test-receipt-march-12.pdf'

function reportQuery(groupId = reportSample.freelance, extra) {
  return new URLSearchParams({
    after: reportSample.after,
    through: reportSample.through,
    accountScope: 'reconciliation',
    groupId,
    ...extra,
  }).toString()
}

export async function checkFinanceReportData(api, dataset) {
  const doubled = dataset === 2
  const summary = await api(report + '?' + reportQuery())
  assert.equal(summary.monthCount, 6)
  assert.equal(summary.totals.netMinor, doubled ? '44400000' : '32400000')
  assert.equal(summary.totals.averageNetMinor, doubled ? '7400000' : '5400000')
  assert.equal(summary.months.find(({ month }) => month === '2026-05').count, 0)
  const categoryId = summary.categories.find(({ name }) => name === 'Юг').id
  const project = await api(report + '?' + reportQuery(undefined, { categoryId }))
  assert.equal(project.totals.averageNetMinor, doubled ? '3700000' : '1800000')
  assert.equal(project.allocation.groupGrossMinor, doubled ? '48000000' : '36000000')
  const details = await api(
    report + '/operations?' + reportQuery(undefined, { categoryId, month: '2026-03' })
  )
  const amount = doubled ? 180000 : 90000
  assert.deepEqual(
    details.items.map((row) => row.amountMinor),
    [(amount * 100) / 3, amount * 100]
  )
  assert.equal(details.next, null)
  assert.equal(details.items[0].source?.name, 'Студия Маяк')
  assert.ok(details.items.every((row) => row.source?.id === details.items[0].source.id))
  assert.equal(details.items[0].attachments?.length ?? 0, 0)
  assert.equal(details.items[1].attachments[0].name, filename)
  const salary = await api(report + '?' + reportQuery(reportSample.salary))
  assert.equal(salary.totals.grossMinor, '15000000')
  const raw = await api(
    'operations?' +
      new URLSearchParams({
        after: reportSample.after,
        through: reportSample.through,
        reconciliation: 'true',
        kind: 'expense',
      })
  )
  assert.deepEqual(
    raw.items.map(({ amountMinor }) => amountMinor),
    [3600000]
  )
  const receipt = Buffer.from(await api(reportSample.receiptPath))
  assert.ok(receipt.includes('Amount: ' + amount + ' RUB'))
}
