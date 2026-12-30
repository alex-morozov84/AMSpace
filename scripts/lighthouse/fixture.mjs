import { randomUUID } from 'node:crypto'
import { loginViaUi, TEST_PASSWORD } from '../../apps/web/e2e/real-stack/helpers.ts'
import {
  prepareOrganization,
  preparePortalOwner,
} from '../../apps/web/e2e/support/organization-fixture.ts'
import { browserLocaleOptions } from '../../apps/web/e2e/support/managed-target.mjs'
import { preparePasswordAccount } from '../../apps/web/e2e/support/password-account.ts'
import { prepareStaffAccess } from '../../apps/web/e2e/support/product-expectations.ts'
import { sessionAudience } from './session-probe.mjs'
import { invariant, scenarioUrl } from '../lib/lighthouse-plan.mjs'

/** Credentials stay in this process and never enter its result file or console. */
export async function prepareFixture(context, m, scenario, alias, step = () => {}) {
  step('fixture-browser-page')
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  if (scenario.id === 'login')
    return { page, fixture: { secrets: [] }, url: scenarioUrl(scenario, m) }
  const email = `audit-${randomUUID()}@e2e.amcore.test`
  step('fixture-prepare-account')
  const subject = await preparePasswordAccount(email, TEST_PASSWORD)
  let organization
  if (scenario.id === 'members') {
    step('fixture-create-organization')
    organization = prepareOrganization(subject, `Audit organization ${randomUUID()}`)
    if (m.productAdminHost) {
      step('fixture-assign-portal-owner')
      preparePortalOwner(subject, organization.id)
    }
  }
  let otherSubject
  if (process.env.AMCORE_AUDIT_ACCEPTANCE === 'true' && scenario.id === 'members') {
    step('fixture-prepare-negative-account')
    const otherEmail = `audit-other-${randomUUID()}@e2e.amcore.test`
    otherSubject = await preparePasswordAccount(otherEmail, TEST_PASSWORD)
    invariant(otherSubject !== subject, 'negative-subject-unproved')
  }
  if (scenario.scope === 'console') {
    step('fixture-promote-console-user')
    const { setSystemRole } = await import('../../apps/web/e2e/real-stack/admin-helpers.ts')
    setSystemRole(email, 'SUPER_ADMIN')
  }
  const fixture = {
    subject,
    staffHost: Boolean(m.productAdminHost),
    otherSubject,
    email,
    organizationName: organization?.name,
    secrets: [TEST_PASSWORD],
  }
  if (scenario.scope === 'console') {
    fixture.consoleHost = m.consoleTopology === 'host'
    fixture.accessPath = fixture.consoleHost ? '/api/access' : '/api/console/access'
  }
  if (sessionAudience(scenario, fixture) === 'staff') prepareStaffAccess(email)
  const url = scenarioUrl(scenario, m, { alias, id: organization?.id })
  // Fresh audience context proves actual password/MFA admission, without copying cookies.
  step('fixture-new-audience-context')
  const session = await context.browser().newContext({
    ...browserLocaleOptions(m),
    baseURL: new URL(url).origin,
    locale: m.baseLocale,
    proxy: { server: m.relay },
    ignoreHTTPSErrors: m.topology === 'host',
    serviceWorkers: 'block',
  })
  const measured = await session.newPage()
  measured.setDefaultTimeout(15_000)
  step('fixture-audience-login')
  const status = await loginViaUi(
    measured,
    email,
    fixture.consoleHost ? { mfa: 'required', surface: 'console' } : undefined
  )
  invariant(status === (fixture.consoleHost ? 202 : 200), 'fixture-audience-login-refused')
  step('fixture-close-setup-context')
  await context.close()
  return {
    page: measured,
    fixture,
    url,
  }
}
