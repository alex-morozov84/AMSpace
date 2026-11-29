import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

import { activeTarget, guardedSql } from '../support/managed-target.mjs'
import { preparePasswordAccount } from '../support/password-account'

import { directApi } from './credential-containment.helpers'
import { TEST_PASSWORD, uniqueEmail } from './helpers'

test('AMSpace denies organization self-service without creating a row', async () => {
  const email = uniqueEmail('creation-denied')
  await preparePasswordAccount(email, TEST_PASSWORD)
  const { accessToken } = await directApi('auth/login', { email, password: TEST_PASSWORD })
  const count = () => guardedSql('SELECT count(*) FROM core.organizations;').trim()
  const before = count()
  const response = await fetch(
    `http://127.0.0.1:${activeTarget().ports.api}/api/v1/organizations`,
    {
      method: 'POST',
      redirect: 'error',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'Self-service forbidden', slug: `e2e-${randomUUID()}` }),
    }
  )

  expect(response.status).toBe(403)
  expect((await response.json()).errorCode).toBe('ORGANIZATION_CREATION_DISABLED')
  expect(count()).toBe(before)
})
