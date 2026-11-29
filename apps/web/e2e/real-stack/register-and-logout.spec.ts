import { expect, test } from '@playwright/test'

import { isProductHome, messages, productPath } from '../shared/product-settings'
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

  await signOutViaUi(page)
  await expect(page).toHaveURL((url) => url.pathname === productPath('/login'))
  await loginViaUi(page, email)
  await expect(page).toHaveURL(isProductHome)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)
})
