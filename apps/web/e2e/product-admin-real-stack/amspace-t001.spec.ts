import { randomUUID } from 'node:crypto'

import { DEFAULT_LOCALE, SERVED_LOCALES } from '@amcore/shared'
import { expect, type Page, test } from '@playwright/test'

import { emailMessages } from '../../../api/src/infrastructure/email/messages'
import { directApi } from '../real-stack/credential-containment.helpers'
import { postBrowserCredentials, signOutViaUi } from '../real-stack/helpers'
import { androidClose, installAndroidCloseProbe } from '../shared/android-close-request'
import { expectNoAxeViolations } from '../shared/axe'
import { messages, messagesForLocale, productPath } from '../shared/product-settings'
import { activeTarget, guardedSql } from '../support/managed-target.mjs'
import { resetBrowserProbeDomainBudget } from '../support/mfa-domain-fixture.mjs'
import {
  consumeSetupMail,
  proveSetupMailbox,
  SETUP_PASSWORD,
  setupCommand,
} from '../support/organization-setup'

import { checkPendingLogout } from './amspace-logout'
import { checkPanelBoundary } from './amspace-panel'
import { financeWorkerPin } from './amspace-worker'

test.use({
  trace: 'off',
  screenshot: 'off',
  video: 'off',
  launchOptions: async ({ launchOptions }, use) => {
    const pin = await financeWorkerPin(activeTarget())
    const args = [...(launchOptions.args ?? []), `--ignore-certificate-errors-spki-list=${pin}`]
    await use({ ...launchOptions, args })
  },
})

async function checkCoinCollection(page: Page) {
  const { coins, portal, meta } = messages
  await page.getByRole('link', { name: portal.numismatics, exact: true }).click()
  await expect(page).toHaveTitle(meta.title)
  await page.getByRole('button', { name: coins.create, exact: true }).click()
  await expect(page.getByText(coins.first, { exact: true })).toBeVisible()
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: coins.filters, exact: true }).click()
  const filters = page.getByRole('dialog', { name: coins.filters })
  await expect(filters.getByRole('combobox', { name: coins.country })).toBeVisible()
  await expectNoAxeViolations(page)
  await page.keyboard.press('Escape')
  await expect(filters).toBeHidden()
}

async function signIn(page: Page, origin: string, email: string) {
  await page.goto(origin + productPath('/login'))
  const { auth } = messages
  await page.getByRole('textbox', { name: auth.email, exact: true }).fill(email)
  await page.getByLabel(auth.password, { exact: true }).fill(SETUP_PASSWORD)
  await page.getByRole('button', { name: auth.login, exact: true }).click()
  await page.waitForURL((url) => url.origin === origin && !url.pathname.endsWith('/login'))
}

async function expectStaffLoginDenied(page: Page, origin: string, email: string) {
  await page.goto(origin + productPath('/login'))
  await page.getByRole('textbox', { name: messages.auth.email, exact: true }).fill(email)
  await page.getByLabel(messages.auth.password, { exact: true }).fill(SETUP_PASSWORD)
  const result = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname.endsWith('/auth/login')
  )
  await page.getByRole('button', { name: messages.auth.login, exact: true }).click()
  expect((await result).status()).toBe(403)
  const profile = await page.request.get(origin + '/api/auth/me')
  expect(profile.status()).toBe(401)
  await page.goto(origin + productPath('/organizations'))
  await expect(page).toHaveURL(/\/login(?:\?|$)/)
}

function mailLink(email: string, origin: string, path: string, button?: string): URL {
  const mail = consumeSetupMail(email)
  if (button) expect(mail.text.includes(button), 'Expected verification email button').toBe(true)
  const urls = mail.text.match(/https?:\/\/[^\s<>"']+/g) ?? []
  const link = urls
    .map((value) => new URL(value))
    .find(
      (url) => url.origin === origin && url.pathname.endsWith(path) && url.searchParams.has('token')
    )
  if (!link) throw new Error('Expected fixture link unavailable')
  return link
}

function portalSetupState(org: string) {
  return JSON.parse(
    guardedSql(
      `SELECT json_build_object('version', "aclVersion", 'audits', (
       SELECT count(*) FROM core.audit_log
       WHERE "organizationId" = :'org' AND action = 'org.member_roles_changed'
        AND "actorType" = 'SYSTEM' AND metadata->>'source' = 'portal-setup'))
     FROM core.organizations WHERE id = :'org';`,
      { org }
    )
  ) as { version: number; audits: number }
}

async function renamePortal(org: string, email: string) {
  const { accessToken } = await directApi('auth/login', { email, password: SETUP_PASSWORD })
  const response = await fetch(
    `http://127.0.0.1:${activeTarget().ports.api}/api/v1/organizations/${org}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ slug: 'amspace-renamed' }),
    }
  )
  expect(response.status).toBe(200)
  expect((await response.json()).slug).toBe('amspace-renamed')
}

async function inviteWithLostResponse(owner: Page, email: string) {
  const routePattern = '**/api/product-admin/portal/*/invitations'
  const ids: string[] = []
  let firstStatus: number | undefined
  await owner.route(routePattern, async (route) => {
    ids.push(route.request().headers()['x-invitation-operation-id'])
    const response = await route.fetch()
    if (ids.length === 1) {
      firstStatus = response.status()
      await route.abort('failed')
    } else await route.fulfill({ response })
  })
  const form = owner.locator('form').filter({
    has: owner.getByRole('textbox', { name: messages.portal.email }),
  })
  async function send() {
    await form.getByRole('textbox', { name: messages.portal.email }).fill(email)
    await form.getByRole('checkbox', { name: messages.portal.finance }).check()
    await form.getByRole('button', { name: messages.portal.sendInvite }).click()
  }
  await send()
  await expect(form.getByRole('alert')).toBeVisible()
  expect(firstStatus).toBe(202)
  await owner.reload()
  await send()
  await expect(
    owner
      .locator('[data-slot=toast]')
      .filter({ hasText: messages.portal.inviteRecorded })
      .getByText(messages.portal.inviteNextStep)
  ).toBeVisible()
  expect(ids[0]).toBeTruthy()
  expect(ids).toEqual([ids[0], ids[0]])
  await owner.unroute(routePattern)
}

async function acceptLocalizedInvitation(guest: Page, origin: string, email: string) {
  const locale = SERVED_LOCALES.find((value) => value !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE
  const labels = messagesForLocale(locale)
  const invitation = mailLink(email, origin, '/invite/accept')
  invitation.pathname = productPath('/invite/accept', locale)
  await guest.goto(invitation.href)
  await expect(guest.locator('html')).toHaveAttribute('lang', locale)
  await guest.getByRole('tab', { name: labels.auth.register, exact: true }).click()
  const registration = guest.getByRole('tabpanel', { name: labels.auth.register, exact: true })
  await registration.getByLabel(labels.auth.password, { exact: true }).fill(SETUP_PASSWORD)
  await registration.getByRole('button', { name: labels.auth.register, exact: true }).click()
  await expect(
    guest.getByRole('heading', { name: labels.invitationRecipient.verifyTitle })
  ).toBeVisible()
  const invitationState = () =>
    guardedSql(
      `SELECT u.locale || ':' || u."emailVerified"::text || ':' || count(m.id)
       FROM core.users u LEFT JOIN core.org_members m ON m."userId" = u.id
       WHERE u."emailCanonical" = :'email' GROUP BY u.locale, u."emailVerified";`,
      { email }
    ).trim()
  expect(invitationState()).toBe(`${locale}:false:0`)

  const verification = await guest.context().newPage()
  const link = mailLink(
    email,
    origin,
    '/verify-email',
    emailMessages[locale]['emailVerification.buttonText']
  )
  expect(link.pathname).toBe(productPath('/verify-email', locale))
  await verification.goto(link.href)
  await expect(
    verification.getByText(labels.auth.verifyEmailSuccess, { exact: true })
  ).toBeVisible()
  await verification.close()
  expect(invitationState()).toBe(`${locale}:true:0`)
  await guest
    .getByRole('button', { name: labels.invitationRecipient.checkVerification, exact: true })
    .click()
  await guest.getByRole('button', { name: labels.invitationRecipient.accept, exact: true }).click()
  await expect(
    guest.getByRole('heading', { name: labels.invitationRecipient.joinedTitle })
  ).toBeVisible()
  expect(invitationState()).toBe(`${locale}:true:1`)
  return locale
}

test('owner invites on staff, guest accepts on site, live grants change in the same session', async ({
  browser,
}) => {
  const target = activeTarget()
  test.skip(target.fixtureProfile !== 'amspace-t001', 'AMSpace isolated fixture required')
  const { product, staff } = target.origins
  if (!staff) throw new Error('Staff host unavailable')
  const ownerContext = await browser.newContext({ ignoreHTTPSErrors: true })
  const guestContext = await browser.newContext({
    ignoreHTTPSErrors: true,
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
  })
  try {
    const owner = await ownerContext.newPage()
    const guest = await guestContext.newPage()
    const ownerEmail = 'amspace-owner@e2e.amcore.test'
    const guestEmail = 'amspace-guest@e2e.amcore.test'
    const publicSignup = await postBrowserCredentials(
      guestContext.request,
      product,
      '/api/auth/register',
      { email: guestEmail, password: SETUP_PASSWORD }
    )
    expect(publicSignup.status()).toBe(403)
    expect((await publicSignup.json()).errorCode).toBe('PUBLIC_SIGNUP_DISABLED')
    const account = setupCommand('prepare-account', { email: ownerEmail })
    const secondEmail = 'amspace-draft@e2e.amcore.test'
    const second = setupCommand('prepare-account', { email: secondEmail })
    await proveSetupMailbox(owner, ownerEmail)
    const { ids } = setupCommand('bootstrap', {
      name: 'AMSpace',
      slug: 'amspace',
      adminUserId: account.userId,
    })
    const setup = { organizationId: ids.organizationId, userId: account.userId }
    await expectStaffLoginDenied(owner, staff, ownerEmail)
    resetBrowserProbeDomainBudget()
    const before = portalSetupState(setup.organizationId)
    expect(setupCommand('portal-roles', setup)).toMatchObject({ status: 'configured' })
    const after = portalSetupState(setup.organizationId)
    expect(after).toEqual({ version: before.version + 1, audits: before.audits + 1 })
    expect(setupCommand('portal-roles', setup)).toMatchObject({ status: 'configured' })
    expect(portalSetupState(setup.organizationId)).toEqual(after)
    await signIn(owner, product, ownerEmail)
    await expect(
      owner.getByRole('link', { name: messages.portal.finance, exact: true })
    ).toBeVisible()
    await expect(
      owner.getByRole('link', { name: messages.portal.numismatics, exact: true })
    ).toBeVisible()

    await signIn(owner, staff, ownerEmail)
    await owner.goto(staff + productPath(`/organizations/${ids.organizationId}`))
    await expect(owner.getByRole('heading', { name: messages.portal.administration })).toBeVisible()
    await renamePortal(ids.organizationId, ownerEmail)
    const portalPage = await ownerContext.newPage()
    await portalPage.goto(product + productPath())
    for (const name of [messages.portal.finance, messages.portal.numismatics])
      await expect(portalPage.getByRole('link', { name, exact: true })).toBeVisible()
    await checkCoinCollection(portalPage)
    await portalPage.close()
    await owner.reload()
    await expect(owner.getByRole('heading', { name: messages.portal.administration })).toBeVisible()
    resetBrowserProbeDomainBudget()
    await inviteWithLostResponse(owner, guestEmail)
    await expect(owner.getByText(messages.portal.pending, { exact: true })).toBeVisible()
    const registrationLocale = await acceptLocalizedInvitation(guest, product, guestEmail)

    for (const replacement of [ownerEmail, guestEmail]) {
      resetBrowserProbeDomainBudget()
      const entry = replacement === ownerEmail ? 'account menu' : 'security page'
      await test.step(`Pending operations on logout from ${entry}`, () =>
        checkPendingLogout(browser, product, ownerEmail, replacement))
    }
    resetBrowserProbeDomainBudget()
    await guest.goto(product + productPath())
    await expect(guest).toHaveURL(product + productPath('/apps/finance'))
    await expect(
      guest.getByRole('heading', { name: messages.financePreview.operations, exact: true })
    ).toBeVisible()
    await expect(guest.locator(`header a[href="${productPath('/apps')}"]`)).toHaveCount(0)
    expect((await guest.goto(product + productPath('/apps/numismatics')))?.status()).toBe(404)

    const financeTab = await guestContext.newPage()
    try {
      await installAndroidCloseProbe(financeTab)
      // Exercise the common session boundary without the legacy journal signal.
      await financeTab.addInitScript(() => {
        Object.defineProperty(window, 'BroadcastChannel', { value: undefined })
      })
      await financeTab.goto(product + productPath('/apps/finance'))
      const journal = financeTab.getByRole('heading', {
        name: messages.financePreview.operations,
        exact: true,
      })
      await expect(journal).toBeVisible()
      await financeTab.getByRole('button', { name: messages.financePreview.addOperation }).click()
      const editor = financeTab.getByRole('dialog')
      await expect(editor).toBeVisible()
      const amount = editor.getByLabel(messages.financePreview.amount, { exact: true })
      await amount.fill('12.34')
      const filename = 'draft-receipt.pdf'
      await editor.getByLabel(messages.financePreview.chooseFiles, { exact: true }).setInputFiles({
        name: filename,
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4'),
      })
      const removeFile = messages.financePreview.removeFile.replace('{name}', filename)
      await editor.getByRole('button', { name: removeFile, exact: true }).click()
      const confirmation = financeTab.getByRole('alertdialog')
      await expect(confirmation).toBeVisible()
      await androidClose(financeTab)
      await expect(confirmation).toBeHidden()
      await expect(amount).toHaveValue('12.34')
      await expect(editor.getByRole('button', { name: removeFile, exact: true })).toBeVisible()
      await androidClose(financeTab)
      await expect(editor).toBeHidden()
      await expect(journal).toBeVisible()
      await guest.goto(product + productPath('/apps/finance'))
      resetBrowserProbeDomainBudget()
      const logoutResponse = guest.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/api/auth/logout' &&
          response.request().method() === 'POST'
      )
      await signOutViaUi(guest)
      expect((await logoutResponse).ok(), 'The server must confirm sign-out').toBe(true)
      await expect(guest).toHaveURL(/\/login(?:\?|$)/)
      await expect(journal).toBeHidden()
      await expect(financeTab).toHaveURL(/\/login(?:\?|$)/)
      resetBrowserProbeDomainBudget()
      await signIn(guest, product, guestEmail)
    } finally {
      await financeTab.close()
    }

    // The second member is fixture data for a separate unsaved form.
    guardedSql(
      `INSERT INTO core.org_members (id, "userId", "organizationId")
       VALUES (:'member', :'user', :'org');`,
      { member: randomUUID(), user: second.userId, org: ids.organizationId }
    )
    resetBrowserProbeDomainBudget()
    await owner.reload()
    const secondMember = owner.locator('form').filter({ hasText: secondEmail })
    const secondDraft = secondMember.getByRole('checkbox', { name: messages.portal.finance })
    await secondDraft.check()
    const member = owner.locator('form').filter({ hasText: guestEmail })
    await member.getByRole('checkbox', { name: messages.portal.numismatics }).check()
    await member.getByRole('button', { name: messages.portal.saveAccess }).click()
    const saved = owner
      .locator('[data-slot=toast]')
      .getByText(messages.portal.saved, { exact: true })
    await expect(saved).toBeVisible()
    expect((await guest.goto(product + productPath('/apps/numismatics')))?.status()).toBe(200)
    await expect(secondDraft).toBeChecked()
    const secondSave = owner.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith(`/members/${second.userId}`)
    )
    await secondMember.getByRole('button', { name: messages.portal.saveAccess }).click()
    expect((await secondSave).status()).toBe(200)
    await member.getByRole('checkbox', { name: messages.portal.finance }).uncheck()
    const revoke = owner.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.includes('/portal/') &&
        new URL(response.url()).pathname.includes('/members/')
    )
    await member.getByRole('button', { name: messages.portal.saveAccess }).click()
    expect((await revoke).status()).toBe(200)
    await guest.goto(product + productPath())
    await expect(guest).toHaveURL(product + productPath('/apps/numismatics'))
    await expect(guest.locator(`header a[href="${productPath('/apps')}"]`)).toHaveCount(0)
    expect((await guest.goto(product + productPath('/apps/finance')))?.status()).toBe(404)
    expect((await guest.goto(product + productPath('/apps/numismatics')))?.status()).toBe(200)
    await guest.goto(staff + productPath(`/organizations/${ids.organizationId}`))
    await expect(guest).toHaveURL(/\/login(?:\?|$)/)
    // Isolate the new-session checks from the preceding access-change journey.
    resetBrowserProbeDomainBudget()
    const separate = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-US' })
    try {
      const page = await separate.newPage()
      await signIn(page, product, guestEmail)
      const soleAppUrl = product + productPath('/apps/numismatics', registrationLocale)
      await expect(page).toHaveURL(soleAppUrl)
      await expect(page.locator('html')).toHaveAttribute('lang', registrationLocale)
      resetBrowserProbeDomainBudget()
      await expectStaffLoginDenied(page, staff, guestEmail)
      await page.goto(product + productPath('/', registrationLocale))
      await expect(page).toHaveURL(soleAppUrl)
      await expect(page.locator('html')).toHaveAttribute('lang', registrationLocale)
    } finally {
      await separate.close()
    }
    await checkPanelBoundary(owner, staff, ids.organizationId, account.userId, guestEmail, () =>
      signIn(owner, staff, ownerEmail)
    )
  } finally {
    await guestContext.close()
    await ownerContext.close()
  }
})
