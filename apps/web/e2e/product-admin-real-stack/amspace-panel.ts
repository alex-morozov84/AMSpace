import { createHash } from 'node:crypto'

import { expect, type Page } from '@playwright/test'

import { logoutViaApi } from '../real-stack/helpers'
import { productPath } from '../shared/product-settings'
import { guardedSql } from '../support/managed-target.mjs'
import { resetBrowserProbeDomainBudget } from '../support/mfa-domain-fixture.mjs'
import { prepareAdminOrganization } from '../support/organization-account'

async function panel(page: Page, url: string, marker: string, visible: boolean) {
  for (const transport of ['html', 'rsc']) {
    const target = new URL(url)
    // Next requires an empty cache key when no router variation headers are sent.
    if (transport === 'rsc') target.searchParams.set('_rsc', '')
    const response = await page.request.get(target.href, {
      headers: transport === 'rsc' ? { RSC: '1' } : {},
      maxRedirects: 0,
    })
    if (visible) {
      expect(response.status()).toBe(200)
      expect(response.headers()['content-type']).toContain(
        transport === 'rsc' ? 'text/x-component' : 'text/html'
      )
    } else {
      expect([200, 303, 307, 308, 401, 403, 404]).toContain(response.status())
    }
    const payload = await response.text()
    const organization = new URL(url).pathname.split('/').at(-1)
    expect(payload.includes(marker), transport).toBe(visible)
    expect(
      payload.includes('/product-admin/portal/' + organization + '/invitations'),
      transport
    ).toBe(visible)
  }
}

export async function checkPanelBoundary(
  page: Page,
  staff: string,
  organizationId: string,
  ownerId: string,
  marker: string,
  login: () => Promise<void>
) {
  resetBrowserProbeDomainBudget()
  const url = (id: string) => staff + productPath('/organizations/' + id)
  const foreign = prepareAdminOrganization(ownerId, 'Separate panel')
  await panel(page, url(organizationId), marker, true)
  await panel(page, url(foreign.id), marker, false)
  const previous = await logoutViaApi(page.request, staff, '/api/product-admin/auth/logout')
  expect(previous.status()).toBe(200)
  await panel(page, url(organizationId), marker, false)
  resetBrowserProbeDomainBudget()
  await login()
  await panel(page, url(organizationId), marker, true)
  const role = 'amspace-' + createHash('sha256').update(organizationId).digest('hex') + '-owner'
  const revoked = guardedSql(
    `WITH removed AS (
      DELETE FROM core.member_roles WHERE "roleId" = :'role' RETURNING id
    ), bumped AS (
      UPDATE core.organizations SET "aclVersion" = "aclVersion" + 1
      WHERE id = :'org' AND EXISTS (SELECT 1 FROM removed) RETURNING id
    ) SELECT count(*) FROM bumped;`,
    { role, org: organizationId }
  )
  expect(revoked.trim()).toBe('1')
  await panel(page, url(organizationId), marker, false)
  expect((await page.request.get(staff + '/api/auth/me')).status()).toBe(401)
}
