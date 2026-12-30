import assert from 'node:assert/strict'
import { test } from 'node:test'
import { psqlArguments } from './local-sql.mjs'
import { financeProfiles, financeReportProfiles } from './amspace-profiles.mjs'
import { selection } from './preview-access.mjs'
import { productProfiles } from './product-preview.mjs'
import { productSetupRequest } from './product-setup.mjs'

const profiles = [
  'amspace-t001',
  'amspace-t004',
  'amspace-t004-pilot',
  'amspace-finance-samples',
  'amspace-finance-report-1',
  'amspace-finance-report-2',
]
test('AMSpace captures six profiles and limits the prototype to t004', async () => {
  assert.deepEqual([...productProfiles.keys()].sort(), [...profiles].sort())
  assert.deepEqual(financeProfiles, profiles.slice(1))
  assert.deepEqual(financeReportProfiles, profiles.slice(-2))
  for (const profile of profiles) {
    const request = { use: 'preview', profile }
    const { policy, product } = await selection(request)
    assert.equal(policy, 'preserve')
    assert.equal(product.capture, true)
    assert.equal(product.web, profile === 'amspace-t004')
    await assert.rejects(selection({ ...request, policy: 'variant' }), /preserve/)
    const m = { fixtureProfile: profile, productStand: product }
    const allowed = (use, input) =>
      productSetupRequest(m, use, input, () => assert.fail('unexpected query'))
    assert.ok(await allowed('mail', { to: 'amspace-guest@e2e.amcore.test' }))
    for (const to of [
      'amspace-owner@e2e.amcore.test',
      'AMSPACE-OWNER@E2E.AMCORE.TEST',
      'outsider@example.test',
    ]) {
      assert.ok(!(await allowed('mail', { to })))
    }
    assert.ok(!(await allowed('e2e', { to: 'amspace-owner@e2e.amcore.test' })))
    assert.ok(
      !(await allowed('preview', {
        command: 'prepare-account',
        input: { email: 'other@example.test' },
      }))
    )
    assert.ok(!(await allowed('preview', { command: 'unexpected', input: {} })))
    assert.ok(!(await allowed('preview', { command: 'status', extra: true })))
  }
})

test('portal-roles requires the exact bootstrap owner and accepts only valid psql variables', async () => {
  const target = { postgres: 'a'.repeat(64), engine: { endpoint: 'unix:///fixture.sock' } }
  const m = { fixtureProfile: 'amspace-t001', productStand: { capture: true, use: 'e2e' } }
  const input = { organizationId: 'org', userId: 'owner' }
  const request = { command: 'portal-roles', input }
  for (const result of ['org', 'another', '']) {
    const args = await productSetupRequest(m, 'e2e', request, (_, sql, vars) => {
      assert.match(sql, /b\."userId"=:'user_id'/)
      assert.ok(psqlArguments(target, vars).includes('user_id=owner'))
      assert.equal(vars.owner, 'amspace-owner@e2e.amcore.test')
      return result
    })
    assert.deepEqual(
      args,
      result === 'org'
        ? ['portal-roles', '--organization-id', 'org', '--user-id', 'owner']
        : undefined
    )
  }
})
