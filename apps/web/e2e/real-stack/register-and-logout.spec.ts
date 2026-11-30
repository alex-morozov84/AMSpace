import { expect, test } from '@playwright/test'

import { isProductHome, messages, productPath } from '../shared/product-settings'
import { expectProtectedRedirect } from '../shared/protected-navigation'
import { preparePasswordAccount } from '../support/password-account'

import { loginViaUi, signOutViaUi, TEST_PASSWORD, uniqueEmail } from './helpers'

// Configured CI retains the base scenario by its Playwright title.
test('register creates an account, lands on the dashboard, logs out and authenticates the same account again', async ({
  page,
}) => {
  const email = uniqueEmail('register-logout')
  await preparePasswordAccount(email, TEST_PASSWORD)
  await loginViaUi(page, email)

  await expect(page).toHaveURL(isProductHome)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)

  const protectedUrl = new URL(page.url())
  const loginUrl = new URL(productPath('/login'), protectedUrl.origin)
  await signOutViaUi(page)
  await expect(page).toHaveURL(
    (url) => url.origin === loginUrl.origin && url.pathname === loginUrl.pathname
  )

  await expectProtectedRedirect(
    page,
    protectedUrl,
    loginUrl,
    page.getByRole('button', { name: messages.auth.login, exact: true }),
    page.getByRole('heading', { name: messages.dashboard.welcome, exact: true })
  )
  await loginViaUi(page, email)
  await expect(page).toHaveURL(isProductHome)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)
})
