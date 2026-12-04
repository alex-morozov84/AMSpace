import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isMobilePublicStorageRequest, mobilePortalPaths } from './mobile-portal-paths.mjs'

const allowed = mobilePortalPaths({
  locales: { enabled: ['en', 'ru'] },
  'admin-console': { alias: 'operations' },
  'product-admin': { alias: 'staff-panel' },
})

test('portal Wi-Fi excludes configured and physical panel paths and dedicated handlers', () => {
  for (const path of [
    '/en/staff-panel/login',
    '/ru/operations',
    '/staff-panel',
    '/ru/admin',
    '/en/manage/organizations',
    '/api/product-admin/auth/browser-context',
    '/api/console/access',
    '/api/operations/access',
    '/ru/%6Danage',
    '/api%2fconsole/access',
    '/en/../manage',
    '/en//manage',
  ])
    assert.equal(allowed(path), false, path)
})

test('portal paths, login, shared portal data and web assets remain available', () => {
  for (const path of [
    '/',
    '/ru/login',
    '/en/account',
    '/api/auth/login',
    '/api/product-access/bootstrap',
    '/sw.js',
    '/_next/static/chunk.js',
    '/en/management-guide',
    '/en/login?returnTo=%2Fen',
  ])
    assert.equal(allowed(path), true, path)
})

test('only reads of the exact public storage path reach the API from the mobile portal', () => {
  const target = '/api/v1/storage/public?key=public%2Favatars%2Fphoto.webp'
  assert.equal(isMobilePublicStorageRequest('GET', target), true)
  assert.equal(isMobilePublicStorageRequest('HEAD', target), true)
  assert.equal(isMobilePublicStorageRequest('POST', target), false)
  assert.equal(isMobilePublicStorageRequest('GET', '/api/v1/auth/me'), false)
  assert.equal(isMobilePublicStorageRequest('GET', '/api/v1/storage/public/extra'), false)
})
