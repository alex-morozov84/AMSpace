import type { getTranslations } from 'next-intl/server'
import {
  FINANCE_ATTACHMENT_COUNT_LIMIT,
  FINANCE_ATTACHMENT_MAX_BYTES,
  FINANCE_ATTACHMENT_MAX_MIB,
} from '@amcore/shared'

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
  const fileHint = escape(
    translate('privateFileHint', {
      count: FINANCE_ATTACHMENT_COUNT_LIMIT,
      size: FINANCE_ATTACHMENT_MAX_MIB,
    })
  )
  const fileTooLarge = escape(translate('attachmentTooLarge', { size: FINANCE_ATTACHMENT_MAX_MIB }))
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
    data-invalid-amount="${t('invalidAmount')}" data-invalid-files="${fileHint}"
    data-file-count-limit="${FINANCE_ATTACHMENT_COUNT_LIMIT}" data-file-max-bytes="${FINANCE_ATTACHMENT_MAX_BYTES}"
    data-file-too-large="${fileTooLarge}"
    data-failed="${t('offlineLocalError')}" data-remove="${t('delete')}">
    <h1 class="visually-hidden">${t('offlineTitle')}</h1>
    <button class="floating-add primary" type="button" aria-label="${t('addOperation')}" hidden>+</button>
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
            <input name="files" aria-describedby="attachment-limits" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple>
          </label>
          <p id="attachment-limits">${fileHint}</p>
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
