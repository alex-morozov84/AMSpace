import {
  financeProfiles,
  financeReportProfiles,
  financeSamplesProfile,
} from './amspace-profiles.mjs'
import { consumeSetupMail } from './setup-mail-consume.mjs'
import { save } from './state.mjs'

const participants = [
  { email: 'finance-user@e2e.amcore.test', application: 'finance', allowed: true },
  { email: 'finance-no-access@e2e.amcore.test', application: 'numismatics', allowed: false },
]

async function invite({ m, owner, guest, copy, extractLink, password, participant }) {
  const { email, application } = participant
  const form = owner
    .locator('form')
    .filter({ has: owner.getByRole('textbox', { name: copy.portal.email }) })
  await form.getByRole('textbox', { name: copy.portal.email }).fill(email)
  await form.getByRole('checkbox', { name: copy.portal[application], exact: true }).check()
  await form.getByRole('button', { name: copy.portal.sendInvite }).click()
  await owner.getByText(copy.portal.inviteRecorded, { exact: true }).waitFor()
  const invitation = await consumeSetupMail(m, email)
  await guest.goto(extractLink(invitation, m.origins.product, ['/invite/accept']))
  await guest.getByRole('tab', { name: copy.auth.register, exact: true }).click()
  const registration = guest.getByRole('tabpanel', { name: copy.auth.register, exact: true })
  await registration.getByLabel(copy.auth.password, { exact: true }).fill(password)
  await registration.getByRole('button', { name: copy.auth.register, exact: true }).click()
  await guest.getByRole('heading', { name: copy.invitationRecipient.verifyTitle }).waitFor()
  const verification = await guest.context().newPage()
  try {
    const message = await consumeSetupMail(m, email)
    await verification.goto(extractLink(message, m.origins.product, ['/verify-email']))
    await verification.getByText(copy.auth.verifyEmailSuccess, { exact: true }).waitFor()
  } finally {
    await verification.close()
  }
  await guest
    .getByRole('button', { name: copy.invitationRecipient.checkVerification, exact: true })
    .click()
  await guest.getByRole('button', { name: copy.invitationRecipient.accept, exact: true }).click()
  await guest.getByRole('heading', { name: copy.invitationRecipient.joinedTitle }).waitFor()
}

export async function prepareFinanceParticipants({
  m,
  browser,
  page: owner,
  copy,
  signIn,
  extractLink,
  password,
}) {
  if (m.purpose !== 'preview' || !financeProfiles.includes(m.fixtureProfile))
    throw new Error('Finance participants require their own managed preview')
  const reportDataset = financeReportProfiles.indexOf(m.fixtureProfile) + 1
  const route = m.origins.product + m.localePrefix + '/apps/finance'
  for (const participant of participants) {
    const { email, allowed } = participant
    const context = await browser.newContext({ ignoreHTTPSErrors: true })
    context.setDefaultNavigationTimeout(120_000)
    try {
      const guest = await context.newPage()
      if (m.financeParticipants?.includes(email))
        await signIn(guest, m.origins.product, m.localePrefix, copy.auth, email)
      else await invite({ m, owner, guest, copy, extractLink, password, participant })
      const samples =
        allowed && m.fixtureProfile === financeSamplesProfile && !m.financeSamplesReady
      const report = allowed && reportDataset > 0
      const [response, journal] = await Promise.all([
        guest.goto(route),
        samples &&
          guest.waitForResponse(
            (result) =>
              result.url().split('?')[0] === m.origins.product + '/api/finance/operations' &&
              result.request().method() === 'GET',
            { timeout: 120_000 }
          ),
      ])
      if (response?.status() !== (allowed ? 200 : 404))
        throw new Error('Unexpected finance route access')
      if (allowed)
        await guest.getByRole('heading', { name: copy.financePreview.title, exact: true }).waitFor()
      m.financeParticipants = [...new Set([...(m.financeParticipants ?? []), email])]
      if (samples) m.financeSamplesAt ??= new Date().toISOString()
      await save(m)
      if (samples) {
        const { prepareFinanceSamples } = await import('./amspace-finance-samples.mjs')
        await prepareFinanceSamples(guest, journal, m.origins.product, m.financeSamplesAt)
        m.financeSamplesReady = true
        await save(m)
      }
      if (report) {
        const { financePreviewApi } = await import('./amspace-finance-api.mjs')
        const { seedFinanceReport } = await import('./amspace-finance-report-samples.mjs')
        const api = await financePreviewApi(guest, undefined, m.origins.product)
        if (!m.financeReportReady) {
          await seedFinanceReport(api, reportDataset)
          m.financeReportReady = true
          await save(m)
        }
        const { checkFinanceReportData } = await import('./amspace-finance-report-check.mjs')
        await checkFinanceReportData(api, reportDataset)
        await guest.reload()
        const labels = copy.financePreview
        await guest.getByRole('tab', { name: labels.reports, exact: true }).click()
        await guest.getByRole('button', { name: labels.incomeReport.cashFlow, exact: true }).click()
        await guest
          .getByRole('heading', { name: labels.incomeReport.detailFilters, exact: true })
          .waitFor()
        console.log('Finance report sample ' + reportDataset + ': API and private receipt verified')
      }
    } finally {
      await context.close()
    }
  }
  console.log('Finance preview: ' + route)
  console.log('Allowed: ' + participants[0].email + ' · Denied: ' + participants[1].email)
  console.log('Demo password: ' + password)
}
