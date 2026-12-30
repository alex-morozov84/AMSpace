import {
  BROWSER_AUTH_HEADERS as headers,
  type BrowserAudience,
  type RequestPrincipal,
} from '@amcore/shared'

import { bindMfaPrincipal } from '../auth/mfa/mfa-principal-binding.js'
import { BrowserSessionContextService } from '../frontend-context/browser-session-context.service.js'

export function bindStaffForTest<T extends RequestPrincipal>(actor: T): T {
  return bindBrowserForTest(actor, 'staff')
}

export function bindBrowserForTest<T extends RequestPrincipal>(
  actor: T,
  audience: BrowserAudience
): T {
  const request = {}
  const key = 'fixture-browser-transport'
  new BrowserSessionContextService({ get: () => key } as never).verify(request, {
    [headers.key]: key,
    [headers.audience]: audience,
    [headers.contextId]: 'staff-fixture',
    [headers.binding]: 'a'.repeat(43),
    [headers.generation]: '1',
  })
  bindMfaPrincipal(request, actor)
  return actor
}
