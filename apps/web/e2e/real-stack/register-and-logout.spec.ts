import { expect, test } from '@playwright/test'

import { isProductHome, messages, productPath } from '../shared/product-settings'
import { expectProtectedRedirect } from '../shared/protected-navigation'
import { preparePasswordAccount } from '../support/password-account'

import { loginViaUi, signOutViaUi, TEST_PASSWORD, uniqueEmail } from './helpers'

test(
  'prepared account loses portal access on logout and signs back in with the same ID',
  { annotation: { type: 'case-id', description: 'existing-account-logout' } },
  async ({ page }) => {
    const email = uniqueEmail('register-logout')
    const userId = await preparePasswordAccount(email, TEST_PASSWORD)
    expect(await loginViaUi(page, email)).toBe(200)
    const identity = await page.request.get('/api/auth/me')
    expect(identity.status()).toBe(200)
    expect((await identity.json()).user.id).toBe(userId)

    await expect(page).toHaveURL(isProductHome)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)

    const protectedUrl = new URL(page.url())
    const loginUrl = new URL(productPath('/login'), protectedUrl.origin)
    await signOutViaUi(page)
    await expect(page).toHaveURL(
      (url) => url.origin === loginUrl.origin && url.pathname === loginUrl.pathname
    )

    await expect(
      page.getByRole('heading', { name: messages.portal.applications, exact: true })
    ).toHaveCount(0)
    await expectProtectedRedirect(
      page,
      protectedUrl,
      loginUrl,
      page.getByRole('button', { name: messages.auth.login, exact: true }),
      page.getByRole('heading', { name: messages.portal.applications, exact: true })
    )
    expect(await loginViaUi(page, email)).toBe(200)
    const signedIn = await page.request.get('/api/auth/me')
    expect(signedIn.status()).toBe(200)
    expect((await signedIn.json()).user.id).toBe(userId)
    await expect(page).toHaveURL(isProductHome)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)
  }
)
