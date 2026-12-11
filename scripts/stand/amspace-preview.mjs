import { amspaceProfiles, financeProfiles } from './amspace-profiles.mjs'
import { readFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import { admitInvocation, endInvocation } from './invocation.mjs'
import { cleanEnvironment } from './process.mjs'
import { relay } from './relay.mjs'
import { executeSetupCommand } from './setup-command.mjs'
import { consumeSetupMail } from './setup-mail-consume.mjs'
import { save } from './state.mjs'

export const ownerEmail = 'amspace-owner@e2e.amcore.test'
export const ownerPassword = 'SetupPassword123'

function assertPreview(m) {
  if (!amspaceProfiles.includes(m.fixtureProfile) || m.purpose !== 'preview' || !m.origins.staff)
    throw new Error('AMSpace acceptance requires its own managed preview')
}

function extractLink(mail, origin, paths) {
  for (const candidate of mail.text.match(/https?:\/\/[^\s<>"']+/g) ?? []) {
    const url = new URL(candidate)
    if (
      url.origin === origin &&
      paths.some((path) => url.pathname.endsWith(path)) &&
      url.searchParams.size === 1 &&
      url.searchParams.has('token')
    )
      return url.href
  }
  throw new Error('Expected local email link is unavailable')
}

export async function printPreviewMailLink(m, email) {
  assertPreview(m)
  if (
    (m.state !== 'preview-verified' && !(m.watchExpected && m.state === 'app-ready')) ||
    email === ownerEmail ||
    !/^[a-z0-9._+-]{1,100}@e2e\.amcore\.test$/i.test(email ?? '')
  )
    throw new Error('Use a test recipient on the verified AMSpace preview')
  const mail = await consumeSetupMail(m, email)
  console.log(extractLink(mail, m.origins.product, ['/invite/accept', '/verify-email']))
}

async function prepareOwner(m, page, copy) {
  const status = await executeSetupCommand(m, { command: 'status' })
  if (status.state === 'completed-intact') {
    if (!m.amspaceOwner || status.ids.userId !== m.amspaceOwner.userId)
      throw new Error('Recorded AMSpace owner does not match the existing organization')
    return status.ids
  }
  const user = await executeSetupCommand(m, {
    command: 'prepare-account',
    input: { email: ownerEmail },
  })
  if (!user.emailVerified) {
    await page.goto(`${m.origins.product}${m.localePrefix}/forgot-password`)
    await page.getByRole('textbox', { name: copy.auth.email, exact: true }).fill(ownerEmail)
    await page.getByRole('button', { name: copy.auth.sendResetLink, exact: true }).click()
    await page.getByText(copy.auth.forgotPasswordSuccess, { exact: true }).waitFor()
    const mail = await consumeSetupMail(m, ownerEmail)
    await page.goto(extractLink(mail, m.origins.product, ['/reset-password']))
    await page.getByLabel(copy.auth.newPassword, { exact: true }).fill(ownerPassword)
    await page.getByRole('button', { name: copy.auth.resetPasswordSubmit, exact: true }).click()
    await page.getByText(copy.auth.resetPasswordSuccess, { exact: true }).waitFor()
  }
  m.amspaceOwner = { userId: user.userId }
  await save(m)
  const result = await executeSetupCommand(m, {
    command: 'bootstrap',
    input: { name: 'AMSpace', slug: 'amspace', adminUserId: user.userId },
  })
  return result.ids
}

async function signIn(page, origin, prefix, auth, email = ownerEmail) {
  await page.goto(`${origin}${prefix}/login`)
  // The server-rendered fields are visible before React handles form submission.
  await page.waitForFunction(() =>
    Array.from(globalThis.document.forms).some((form) =>
      Object.keys(form).some(
        (key) => key.startsWith('__reactProps') && typeof form[key]?.onSubmit === 'function'
      )
    )
  )
  await page.getByRole('textbox', { name: auth.email, exact: true }).fill(email)
  await page.getByLabel(auth.password, { exact: true }).fill(ownerPassword)
  await page.getByRole('button', { name: auth.login, exact: true }).click()
  await page.waitForURL((url) => url.origin === origin && !url.pathname.endsWith('/login'))
}

export async function previewAmspace(m) {
  assertPreview(m)
  await admitInvocation(m)
  let proxy, browser
  try {
    const require = createRequire(join(m.worktree, 'apps/web/package.json'))
    const { chromium } = require('@playwright/test')
    const copy = JSON.parse(
      await readFile(join(m.snapshot, 'apps/web/messages', `${m.baseLocale}.json`), 'utf8')
    )
    const tmp = join(m.worktree, '.amcore/stands', m.id, 'tmp')
    await mkdir(tmp, { recursive: true, mode: 0o700 })
    proxy = await relay(Object.values(m.origins))
    browser = await chromium.launch({
      proxy: { server: proxy.url },
      env: cleanEnvironment({ TMPDIR: tmp }),
      args: ['--proxy-bypass-list=<-loopback>'],
    })
    const context = await browser.newContext({ ignoreHTTPSErrors: true })
    // The development server compiles auth and administration routes on first navigation.
    if (m.watchExpected) context.setDefaultNavigationTimeout(120_000)
    const page = await context.newPage()
    const ids = await prepareOwner(m, page, copy)
    await executeSetupCommand(m, {
      command: 'portal-roles',
      input: { organizationId: ids.organizationId, userId: ids.userId },
    })
    await signIn(page, m.origins.product, m.localePrefix, copy.auth)
    for (const app of [copy.portal.finance, copy.portal.numismatics])
      await page.getByRole('link', { name: app, exact: true }).waitFor()
    await signIn(page, m.origins.staff, m.localePrefix, copy.auth)
    const administration = `${m.origins.staff}${m.localePrefix}/organizations/${ids.organizationId}`
    await page.goto(administration)
    await page.getByRole('heading', { name: copy.portal.administration, exact: true }).waitFor()
    if (financeProfiles.includes(m.fixtureProfile)) {
      const { prepareFinanceParticipants } = await import('./amspace-finance-preview.mjs')
      await prepareFinanceParticipants({
        m,
        browser,
        page,
        copy,
        signIn,
        extractLink,
        password: ownerPassword,
      })
    }
    if (!m.watchExpected) m.state = 'preview-verified'
    await save(m)
    console.log(
      `AMSpace preview: ${m.id}\nPortal: ${m.origins.product}${m.localePrefix}\nAdministration: ${administration}\nOwner: ${ownerEmail}\nDemo password: ${ownerPassword}`
    )
  } finally {
    await browser?.close()
    await proxy?.close()
    endInvocation(m)
  }
}
