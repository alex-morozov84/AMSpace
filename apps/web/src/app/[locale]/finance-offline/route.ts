import { getTranslations } from 'next-intl/server'
import { parseSupportedLocale, SERVED_LOCALES } from '@amcore/shared'

import { renderFinanceOffline } from '@/_pages/portal'
import { NONCE_REQUEST_HEADER } from '@/shared/lib/csp/constants'

export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const locale = parseSupportedLocale((await params).locale)
  if (!locale) return new Response(null, { status: 404 })
  const t = await getTranslations({ locale, namespace: 'financePreview' })
  const html = renderFinanceOffline(
    locale,
    SERVED_LOCALES.length > 1 ? '/' + locale : '',
    t,
    request.headers.get(NONCE_REQUEST_HEADER) ?? ''
  )
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
