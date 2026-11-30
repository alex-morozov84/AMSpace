import type { getTranslations } from 'next-intl/server'

type Locale = Awaited<ReturnType<typeof getTranslations<'financePreview'>>>

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
const escape = (value: string) => value.replace(/[&<>"']/g, (character) => escapes[character]!)

export function renderFinanceOffline(
  locale: string,
  prefix: string,
  translate: Locale,
  nonce: string
): string {
  const t = (key: Parameters<Locale>[0]) => escape(translate(key))
  return `<!doctype html>
<html lang="${escape(locale)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t('offlineTitle')}</title>
  <link rel="stylesheet" href="/finance-offline.css">
  <script nonce="${escape(nonce)}" src="/finance-offline-shell.js" defer></script>
</head>
<body>
  <main data-income="${t('income')}" data-expense="${t('expense')}"
    data-not-trusted="${t('offlineUntrusted')}" data-saved="${t('offlineSaved')}"
    data-invalid-amount="${t('invalidAmount')}" data-invalid-files="${t('privateFileHint')}"
    data-failed="${t('offlineLocalError')}">
    <h1>${t('offlineTitle')}</h1>
    <p>${t('offlineIntro')}</p>
    <a href="${escape(prefix)}/apps/finance">${t('offlineTryOnline')}</a>
    <p role="status"></p>
    <p role="alert"></p>
    <form hidden novalidate>
      <label>${t('amount')}<input name="amount" inputmode="decimal" autocomplete="off" required></label>
      <label>${t('filterCategory')}<input name="category" maxlength="120"></label>
      <label>${t('note')}<textarea name="note" maxlength="2000"></textarea></label>
      <label>${t('chooseFiles')}<input name="files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple></label>
      <div class="actions">
        <button type="submit" value="expense">${t('expense')}</button>
        <button type="submit" value="income">${t('income')}</button>
      </div>
    </form>
    <h2>${t('offlinePending')}</h2>
    <ol></ol>
  </main>
</body>
</html>`
}
