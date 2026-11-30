import { DEFAULT_LOCALE, SERVED_LOCALES } from '@amcore/shared'
import { expect, test } from '@playwright/test'

import { verifyLocaleUrl } from '../shared/locale-switcher-journey'
import { messagesForLocale, productPath } from '../shared/product-settings'

test('locale navigation preserves query, event-time fragment and history', async ({ page }) => {
  await verifyLocaleUrl(page)
})

const alternate = SERVED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE)
if (alternate) {
  const locale = alternate
  test('native keyboard typeahead changes locale while focus and Escape do not navigate', async ({
    page,
  }) => {
    // Chromium native typeahead needs a key event, which Playwright can send for ASCII.
    // Start on the other locale when the configured default supplies that key.
    const start = SERVED_LOCALES.includes('en') && locale === 'en' ? DEFAULT_LOCALE : locale
    await page.goto(productPath('/login', start))
    await page.locator('html[data-route-progress-ready]').waitFor()
    const selector = page.getByRole('combobox', {
      name: messagesForLocale(start).locale.label,
      exact: true,
    })
    await selector.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(selector).toBeFocused()
    await expect(page.locator('html')).toHaveAttribute('lang', start)
    const options = await selector.locator('option').evaluateAll((elements) =>
      elements.map((option) => ({
        value: (option as HTMLOptionElement).value,
        initial: Array.from(option.textContent?.trim().toLowerCase() ?? '')[0],
      }))
    )
    const target = options.find(
      (option) =>
        option.value !== start &&
        /^[a-z]$/.test(option.initial ?? '') &&
        options.filter((other) => other.initial === option.initial).length === 1
    )
    const startIndex = options.findIndex((option) => option.value === start)
    const adjacent = options[startIndex + 1] ?? options[startIndex - 1]
    const expected = target?.value ?? adjacent.value
    if (target?.initial) {
      await selector.press(target.initial)
    } else {
      await selector.press(options[startIndex + 1] ? 'ArrowDown' : 'ArrowUp')
    }
    await expect(page.locator('html')).toHaveAttribute('lang', expected)
    await page.getByRole('combobox').press('Escape')
    await expect(page).toHaveURL(
      productPath(
        '/login',
        SERVED_LOCALES.find((code) => code === expected)
      )
    )
  })

  test('a pending locale choice stays selected and disables further selection', async ({
    page,
  }) => {
    let release!: () => void
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(
      (url) => url.pathname === productPath('/login', locale),
      async (route) => {
        await blocked
        await route.continue()
      }
    )
    try {
      await page.goto(productPath('/login'))
      await page.locator('html[data-route-progress-ready]').waitFor()
      await page.getByRole('combobox').selectOption(locale)
      await expect(page.getByRole('combobox')).toHaveValue(locale)
      await expect(page.getByRole('combobox')).toBeDisabled()
      await expect(page.getByTestId('route-progress-bar')).toBeVisible()
      release()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.getByRole('combobox')).toBeEnabled()
      await expect(page.getByTestId('route-progress-bar')).toBeHidden({ timeout: 2000 })
    } finally {
      release()
    }
  })
}
