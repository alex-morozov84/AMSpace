import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { DEFAULT_LOCALE } from '@amcore/shared'
import { expect, type Page, test } from '@playwright/test'

import { androidClose, installAndroidCloseProbe } from '../shared/android-close-request'
import { expectNoAxeViolations } from '../shared/axe'
import { messages, productPath } from '../shared/product-settings'
import { activeTarget } from '../support/managed-target.mjs'

import { prepareAndSignIn, signOutViaUi, uniqueEmail } from './helpers'

/**
 * Account menu, settings and avatar editing against the real stack: a real upload through
 * the BFF to `apps/api`, the media pipeline and the configured public base. The image must load
 * from the public files origin the web CSP allows (`WEB_PUBLIC_FILES_ORIGIN`); this lane runs the
 * enforcing production CSP, so a blocked image would be a recorded violation here.
 */
// Texts come from the active catalogue, so the spec follows the project's locale choice.
const t = JSON.parse(
  readFileSync(join(activeTarget().snapshot, `apps/web/messages/${DEFAULT_LOCALE}.json`), 'utf8')
).account

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)
const png = (name = 'photo.png', buffer: Buffer = PNG) => ({
  name,
  mimeType: 'image/png',
  buffer,
})

async function collectCspViolations(page: Page): Promise<string[]> {
  const violations: string[] = []
  await page.exposeFunction('__reportCspViolation', (detail: string) => violations.push(detail))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      // @ts-expect-error -- exposed by exposeFunction above
      window.__reportCspViolation(`${event.violatedDirective}: ${event.blockedURI}`)
    })
  })
  return violations
}

async function openProfile(page: Page) {
  await page.getByLabel(t.menuLabel).click()
  await page.getByRole('menuitem', { name: t.settings, exact: true }).click()
  await expect(page).toHaveURL(productPath('/settings'))
  const profile = page.locator('section').filter({
    has: page.getByRole('heading', { name: t.profile, exact: true }),
  })
  await expect(profile.getByLabel(t.avatar.photoLabel, { exact: true })).toBeAttached()
  return profile
}

async function expectLoaded(image: ReturnType<Page['locator']>) {
  await expect(image).toBeVisible()
  await expect
    .poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
}

test.describe('account menu and avatar', () => {
  test('uploads, replaces and removes a photo that loads from the public files origin', async ({
    page,
  }) => {
    await installAndroidCloseProbe(page)
    const violations = await collectCspViolations(page)
    await prepareAndSignIn(page, uniqueEmail('avatar'), { name: 'Avatar Fixture' })

    const trigger = page.getByLabel(t.menuLabel)
    await expect(trigger).toContainText('Avatar Fixture')
    await expect(trigger.locator('[data-initials="AF"]')).toBeVisible()

    const profile = await openProfile(page)
    await expect(profile.getByLabel(t.nameLabel, { exact: true })).toHaveValue('Avatar Fixture')
    const input = profile.getByLabel(t.avatar.photoLabel, { exact: true })
    await input.setInputFiles(png())
    await expect(profile.getByText(t.avatar.uploaded)).toBeVisible()

    const headerImage = trigger.locator('img')
    await expectLoaded(headerImage)
    const first = await headerImage.getAttribute('src')
    expect(first).toContain('/storage/public')
    await expectLoaded(profile.getByRole('img'))

    // Replace: a new upload yields a new versioned URL.
    await input.setInputFiles(png('second.png'))
    await expect(headerImage).not.toHaveAttribute('src', first!)
    await expectLoaded(headerImage)

    const url = page.url()
    await profile.getByRole('button', { name: t.avatar.remove }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await androidClose(page)
    await expect(page.getByRole('alertdialog')).toBeHidden()
    await expectLoaded(profile.getByRole('img'))
    await expect(page).toHaveURL(url)

    // Remove needs the confirmation, then the initials come back.
    await profile.getByRole('button', { name: t.avatar.remove }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: t.avatar.removeConfirm })
      .click()
    await expect(profile.getByText(t.avatar.removed)).toBeVisible()
    await expect(trigger.locator('[data-initials="AF"]')).toBeVisible()

    expect(violations, `CSP violations: ${violations.join(', ')}`).toHaveLength(0)
  })

  test('refuses a wrong file type and an oversized photo with a clear message', async ({
    page,
  }) => {
    await prepareAndSignIn(page, uniqueEmail('avatar-refuse'), { name: 'Avatar Refuse' })
    const profile = await openProfile(page)
    const input = profile.getByLabel(t.avatar.photoLabel, { exact: true })

    await input.setInputFiles({
      name: 'note.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('x'),
    })
    await expect(profile.getByText(t.avatar.invalidType)).toBeVisible()

    await input.setInputFiles(png('bad.png', Buffer.alloc(2 * 1024 * 1024 + 1)))
    await expect(profile.getByText(t.avatar.prepareFailed)).toBeVisible()
    await input.setInputFiles(png('big.png', Buffer.alloc(24 * 1024 * 1024 + 1)))
    await expect(profile.getByText(t.avatar.sourceLarge)).toBeVisible()
    await expect(profile.getByRole('button', { name: t.avatar.remove })).toHaveCount(0)
  })

  test('works with the keyboard only and returns focus to the menu button', async ({ page }) => {
    await prepareAndSignIn(page, uniqueEmail('avatar-keys'), { name: 'Avatar Keys' })
    const trigger = page.getByLabel(t.menuLabel)
    await trigger.focus()
    await page.keyboard.press('ArrowDown')
    const settings = page.getByRole('menuitem', { name: t.settings, exact: true })
    await expect(settings).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(settings).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(productPath('/settings'))
    await expect(page.getByRole('heading', { name: t.profile, exact: true })).toBeVisible()
  })

  test(
    'has no axe violations with the menu open or on the settings page',
    { annotation: { type: 'case-id', description: 'account-menu-and-settings-accessibility' } },
    async ({ page }) => {
      await prepareAndSignIn(page, uniqueEmail('avatar-axe'), { name: 'Avatar Axe' })
      await page.getByLabel(t.menuLabel).click()
      await expect(page.getByRole('menu')).toBeVisible()
      await expectNoAxeViolations(page)
      await page.keyboard.press('Escape')
      const profile = await openProfile(page)
      await expect(profile.getByRole('button', { name: t.avatar.choose })).toBeVisible()
      await expectNoAxeViolations(page)
    }
  )

  test('fits a narrow screen: only the avatar shows, the menu still works', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await prepareAndSignIn(page, uniqueEmail('avatar-narrow'), { name: 'Avatar Narrow' })
    // Found by label, not role: an open modal dialog hides the rest of the page from role queries.
    const trigger = page.getByLabel(t.menuLabel)
    await expect(trigger).toBeVisible()
    await expect(trigger.getByText('Avatar Narrow')).toBeHidden()
    await trigger.click()
    await expect(
      page.getByRole('menuitem', { name: messages.auth.logout, exact: true })
    ).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  })

  test('signs out from the menu', async ({ page }) => {
    await prepareAndSignIn(page, uniqueEmail('avatar-logout'), { name: 'Avatar Logout' })
    await signOutViaUi(page)
    await expect(page).toHaveURL(/\/login/)
  })
})
