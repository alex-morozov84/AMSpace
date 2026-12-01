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
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${t('offlineTitle')}</title>
  <link rel="stylesheet" href="/finance-offline.css">
  <script nonce="${escape(nonce)}" src="/finance-offline-shell.js" defer></script>
</head>
<body>
  <main data-finance-url="${escape(prefix)}/apps/finance"
    data-not-trusted="${t('offlineUntrusted')}" data-saved="${t('offlineSaved')}"
    data-invalid-amount="${t('invalidAmount')}" data-invalid-files="${t('privateFileHint')}"
    data-failed="${t('offlineLocalError')}" data-remove="${t('delete')}">
    <h1 class="visually-hidden">${t('offlineTitle')}</h1>
    <div class="quick-entry" hidden>
      <a class="menu" href="${escape(prefix)}/apps/finance">${t('journal')}</a>
      <button class="quick-button" type="button" data-kind="income">${t('income')}</button>
      <button class="quick-button primary" type="button" data-kind="expense">${t('expense')}</button>
      <button class="floating-add primary" type="button" aria-label="${t('addOperation')}">+</button>
    </div>
    <p class="notice" role="alert"></p>
    <p class="toast" role="status"></p>
    <dialog aria-labelledby="operation-title">
      <form novalidate>
        <header>
          <h2 id="operation-title"></h2>
          <div class="kind-switch" role="group" aria-label="${t('type')}">
            <button type="button" data-kind="expense">${t('expense')}</button>
            <button type="button" data-kind="income">${t('income')}</button>
          </div>
          <button type="button" class="icon close" aria-label="${t('close')}">&times;</button>
        </header>
        <div class="fields">
          <label>${t('amount')}<input name="amount" inputmode="decimal" autocomplete="off" required autofocus></label>
          <label class="picker">
            <span>${t('chooseFiles')}</span>
            <input name="files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple>
          </label>
          <ul class="files" aria-label="${t('files')}"></ul>
          <p role="alert"></p>
        </div>
        <footer><button class="primary save" type="submit">${t('save')}</button></footer>
      </form>
    </dialog>
  </main>
</body>
</html>`
}
