import { expect, test } from '@playwright/test'

import { isProductHome, messages, productPath } from '../shared/product-settings'

import { loginViaUi, registerViaUi, signOutViaUi, uniqueEmail } from './helpers'

/**
 * Real registration and second login traverse the BFF, API and Redis session vault.
 *
 * Deliberately registers with no `name` — `registerSchema`'s `name` is
 * optional. Successful registration and login confirm the field can be omitted.
 */
test('register creates an account, lands on the dashboard, logs out and authenticates the same account again', async ({
  page,
}) => {
  const email = uniqueEmail('register-logout')
  await registerViaUi(page, email)

  await expect(page).toHaveURL(isProductHome)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)

  await signOutViaUi(page)
  await expect(page).toHaveURL((url) => url.pathname === productPath('/login'))
  await loginViaUi(page, email)
  await expect(page).toHaveURL(isProductHome)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(messages.portal.applications)
})
