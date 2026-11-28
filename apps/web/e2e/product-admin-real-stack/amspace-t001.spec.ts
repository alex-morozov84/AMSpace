import { expect, type Page, test } from '@playwright/test'

import { postBrowserCredentials } from '../real-stack/helpers'
import { messages, messagesForLocale, productPath } from '../shared/product-settings'
import { activeTarget } from '../support/managed-target.mjs'
import {
  consumeSetupMail,
  proveSetupMailbox,
  SETUP_PASSWORD,
  setupCommand,
} from '../support/organization-setup'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

async function signIn(page: Page, origin: string, email: string) {
  await page.goto(origin + productPath('/login'))
  await page.getByRole('textbox', { name: messages.auth.email, exact: true }).fill(email)
  await page.getByLabel(messages.auth.password, { exact: true }).fill(SETUP_PASSWORD)
  await page.getByRole('button', { name: messages.auth.login, exact: true }).click()
  await page.waitForURL((url) => url.origin === origin && !url.pathname.endsWith('/login'))
}

function mailLink(email: string, origin: string, path: string): URL {
  const mail = consumeSetupMail(email)
  const urls = mail.text.match(/https?:\/\/[^\s<>"']+/g) ?? []
  const link = urls
    .map((value) => new URL(value))
    .find(
      (url) => url.origin === origin && url.pathname.endsWith(path) && url.searchParams.has('token')
    )
  if (!link) throw new Error('Expected fixture link unavailable')
  return link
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
    const account = setupCommand('prepare-account', { email: ownerEmail })
    await proveSetupMailbox(owner, ownerEmail)
    const { ids } = setupCommand('bootstrap', {
      name: 'AMSpace',
      slug: 'amspace',
      adminUserId: account.userId,
    })
    expect(
      setupCommand('portal-roles', { organizationId: ids.organizationId, userId: account.userId })
    ).toMatchObject({ status: 'configured' })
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
    const invite = owner
      .locator('form')
      .filter({ has: owner.getByRole('textbox', { name: messages.portal.email }) })
    await invite.getByRole('textbox', { name: messages.portal.email }).fill(guestEmail)
    await invite.getByRole('checkbox', { name: messages.portal.finance }).check()
    await invite.getByRole('button', { name: messages.portal.sendInvite }).click()
    const notice = owner
      .locator('[data-slot=toast]')
      .filter({ hasText: messages.portal.inviteRecorded })
    await expect(notice.getByText(messages.portal.inviteNextStep)).toBeVisible()
    await expect(owner.getByText(messages.portal.pending, { exact: true })).toBeVisible()
    await guest.goto(mailLink(guestEmail, product, '/invite/accept').href)
    await guest.getByRole('tab', { name: messages.auth.register, exact: true }).click()
    const registration = guest.getByRole('tabpanel', { name: messages.auth.register, exact: true })
    await registration.getByLabel(messages.auth.password, { exact: true }).fill(SETUP_PASSWORD)
    await registration.getByRole('button', { name: messages.auth.register, exact: true }).click()
    await expect(
      guest.getByRole('heading', { name: messages.invitationRecipient.verifyTitle })
    ).toBeVisible()
    const verification = await guestContext.newPage()
    const verificationLink = mailLink(guestEmail, product, '/verify-email')
    expect(verificationLink.pathname).toBe(productPath('/verify-email'))
    await verification.goto(verificationLink.href)
    const verificationLocale =
      (await verification.locator('html').getAttribute('lang')) === 'en' ? 'en' : 'ru'
    await expect(
      verification.getByText(messagesForLocale(verificationLocale).auth.verifyEmailSuccess, {
        exact: true,
      })
    ).toBeVisible()
    await verification.close()
    await guest
      .getByRole('button', { name: messages.invitationRecipient.checkVerification, exact: true })
      .click()
    await guest
      .getByRole('button', { name: messages.invitationRecipient.accept, exact: true })
      .click()
    await expect(
      guest.getByRole('heading', { name: messages.invitationRecipient.joinedTitle })
    ).toBeVisible()

    await guest.goto(product + productPath())
    await expect(
      guest.getByRole('link', { name: messages.portal.finance, exact: true })
    ).toBeVisible()
    await expect(
      guest.getByRole('link', { name: messages.portal.numismatics, exact: true })
    ).toHaveCount(0)
    await guest.getByRole('link', { name: messages.portal.finance, exact: true }).click()
    await expect(
      guest.getByRole('heading', { name: messages.portal.finance, exact: true })
    ).toBeVisible()
    await guest.getByRole('link', { name: messages.portal.applications, exact: true }).click()
    expect((await guest.goto(product + productPath('/apps/numismatics')))?.status()).toBe(404)

    await owner.reload()
    const member = owner.locator('form').filter({ hasText: guestEmail })
    await member.getByRole('checkbox', { name: messages.portal.numismatics }).check()
    await member.getByRole('button', { name: messages.portal.saveAccess }).click()
    const saved = owner
      .locator('[data-slot=toast]')
      .getByText(messages.portal.saved, { exact: true })
    await expect(saved).toBeVisible()
    expect((await guest.goto(product + productPath('/apps/numismatics')))?.status()).toBe(200)
    await member.getByRole('checkbox', { name: messages.portal.finance }).uncheck()
    const revoke = owner.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.includes('/portal/') &&
        new URL(response.url()).pathname.includes('/members/')
    )
    await member.getByRole('button', { name: messages.portal.saveAccess }).click()
    expect((await revoke).status()).toBe(200)
    expect((await guest.goto(product + productPath('/apps/finance')))?.status()).toBe(404)
    await guest.goto(staff + productPath(`/organizations/${ids.organizationId}`))
    await expect(guest).toHaveURL(/\/login(?:\?|$)/)
  } finally {
    await guestContext.close()
    await ownerContext.close()
  }
})
