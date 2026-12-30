import { randomUUID } from 'node:crypto'

import { type Browser, expect, type Page } from '@playwright/test'

import { logoutViaApi, postBrowserCredentials, signOutViaUi } from '../real-stack/helpers'
import { messages, productPath } from '../shared/product-settings'
import { SETUP_PASSWORD } from '../support/organization-setup'

async function queue(page: Page, ownerId: string, id?: string, list = false) {
  return page.evaluate(
    async ({ ownerId, id, list }) => {
      const sw = (await navigator.serviceWorker.getRegistration())?.active
      if (!sw) throw new Error('finance-worker-unavailable')
      const channel = new MessageChannel()
      const response = new Promise<unknown>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('finance-worker-timeout')), 8000)
        channel.port1.onmessage = ({ data }) => {
          window.clearTimeout(timer)
          if (data.ok) resolve(data.value)
          else reject(new Error(data.code))
        }
      })
      sw.postMessage(
        {
          scope: 'finance-offline',
          command: list ? 'list' : id ? 'enqueue' : 'pending',
          args: {
            ownerId,
            operation: { id, amountMinor: 1234, kind: 'expense', currency: 'RUB', files: [] },
          },
        },
        [channel.port2]
      )
      return response.finally(() => channel.port1.close())
    },
    { ownerId, id, list }
  )
}

export async function checkPendingLogout(
  browser: Browser,
  origin: string,
  email: string,
  replacement: string
) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'allow' })
  const login = (email: string) =>
    postBrowserCredentials(context.request, origin, '/api/auth/login', {
      email,
      password: SETUP_PASSWORD,
    })
  const profile = () => context.request.get(origin + '/api/auth/me')
  try {
    expect((await login(email)).status()).toBe(200)
    const before = await profile()
    const ownerId = (await before.json()).user.id
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    page.setDefaultNavigationTimeout(30_000)
    await page.goto(origin + productPath('/apps/finance'))
    const t = messages.financePreview
    await expect(page.getByRole('heading', { name: t.operations, exact: true })).toBeVisible()
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const registration = await navigator.serviceWorker.getRegistration()
            return registration?.active?.state ?? registration?.installing?.state ?? 'unregistered'
          }),
        { timeout: 15000 }
      )
      .toBe('activated')
    await expect
      .poll(
        async () => {
          try {
            const rows = await queue(page, ownerId, undefined, true)
            return Array.isArray(rows) ? rows.length : 'invalid-response'
          } catch (error) {
            if (error instanceof Error && error.message.includes('not-trusted'))
              return 'not-trusted'
            throw error
          }
        },
        { timeout: 15000 }
      )
      .toBe(0)
    await queue(page, ownerId, randomUUID())
    expect(await queue(page, ownerId)).toBe(1)
    const security = email !== replacement
    if (security) await page.goto(origin + productPath('/account/security'))
    const ask = () =>
      security
        ? page.getByRole('button', { name: messages.accountMfa.exit, exact: true }).click()
        : signOutViaUi(page)
    const dialog = page.getByRole('alertdialog', { name: t.offlineLogoutTitle })
    await ask()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: t.cancel, exact: true }).click()
    await expect(dialog).toBeHidden()
    expect(await queue(page, ownerId)).toBe(1)
    expect(
      (await profile()).headers()['x-amcore-context-session'] ===
        before.headers()['x-amcore-context-session']
    ).toBe(true)
    await ask()
    await expect(dialog).toBeVisible()
    expect((await logoutViaApi(context.request, origin)).status()).toBe(200)
    expect((await login(replacement)).status()).toBe(200)
    const after = await profile()
    const binding = after.headers()['x-amcore-context-session']
    expect(binding).toBeTruthy()
    expect(binding === before.headers()['x-amcore-context-session']).toBe(false)
    let posts = 0
    page.on('request', (req) => {
      if (req.url() === origin + '/api/auth/logout' && req.method() === 'POST') posts++
    })
    await dialog.getByRole('button', { name: t.offlineLogoutConfirm, exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(
      page.locator('[data-slot=alert]').filter({ hasText: messages.errors.CONTEXT_SESSION_CHANGED })
    ).toBeVisible()
    const current = await profile()
    expect((await current.json()).user.email).toBe(replacement)
    expect(current.headers()['x-amcore-context-session'] === binding).toBe(true)
    expect(posts).toBe(0)
    expect(await queue(page, ownerId)).toBe(1)
  } finally {
    await context.close()
  }
}
