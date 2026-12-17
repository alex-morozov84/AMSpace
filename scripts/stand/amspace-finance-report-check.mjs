import assert from 'node:assert/strict'
import { URLSearchParams } from 'node:url'

import { reportSample } from './amspace-finance-report-samples.mjs'

const root = '/api/finance/operations'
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
  return receipt
}

function waitForRead(page, path, match) {
  return page.waitForResponse(
    (response) => {
      const url = new URL(response.url())
      return (
        response.ok() &&
        response.request().method() === 'GET' &&
        url.pathname === path &&
        match(url.searchParams)
      )
    },
    { timeout: 60000 }
  )
}

export function waitForDirectFinanceReport(page) {
  return waitForRead(
    page,
    root + '/monthly-report',
    (params) =>
      !params.has('reconciliation') &&
      Date.parse(params.get('through')) - Date.parse(params.get('after')) >= 365 * 86400000
  )
}

async function openReconciledReport(page, route, copy) {
  await page.goto(route + '?tab=balance')
  const expected = waitForRead(
    page,
    root + '/monthly-report',
    (params) =>
      params.get('reconciliation') === 'true' &&
      Date.parse(params.get('after')) === Date.parse(reportSample.after) &&
      Date.parse(params.get('through')) === Date.parse(reportSample.through)
  )
  await Promise.all([
    expected,
    page.getByRole('button', { name: copy.reconcile.flow, exact: true }).click(),
  ])
  await page.getByRole('button', { name: copy.reconcile.more, exact: true }).click()
  await page.getByText(copy.reconcile.fromReport, { exact: false }).waitFor()
}

async function openReceipt(page, copy, locale, receipt) {
  const month = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date('2026-03-01T00:00:00.000Z'))
  const march = page.getByRole('button', { name: new RegExp('^' + month + ',') })
  await march.click()
  await page.getByRole('button', { name: copy.previewFile.replace('{name}', filename) }).click()
  const file = page.getByRole('link', { name: copy.openAttachment, exact: true })
  await file.waitFor()
  const href = await file.getAttribute('href')
  assert.ok(href?.startsWith('blob:'))
  const opened = await file.evaluate(async (anchor) => {
    const response = await fetch(anchor.href)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  assert.deepEqual(Buffer.from(opened), receipt)
  const [popup] = await Promise.all([page.waitForEvent('popup'), file.click()])
  await popup.close()
  await page.keyboard.press('Escape')
  assert.equal(await march.getAttribute('aria-pressed'), 'true')
}

export async function checkFinanceReportBrowser(page, route, copy, locale, receipt) {
  const problems = []
  const onError = (error) => problems.push(error.message)
  page.on('pageerror', onError)
  try {
    await openReconciledReport(page, route, copy)
    await openReceipt(page, copy, locale, receipt)
    const period = page.getByRole('combobox', { name: copy.period, exact: true })
    await period.click()
    const changed = waitForRead(
      page,
      root + '/monthly-report',
      (params) =>
        params.get('reconciliation') === 'true' && !params.has('after') && !params.has('through')
    )
    await Promise.all([
      changed,
      page.getByRole('option', { name: copy.allTime, exact: true }).click(),
    ])
    assert.deepEqual(problems, [])
  } finally {
    page.off('pageerror', onError)
  }
}
