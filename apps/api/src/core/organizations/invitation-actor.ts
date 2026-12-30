import { createParamDecorator, type ExecutionContext } from '@nestjs/common'

import type { RequestPrincipal } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import { apiKeyAdmission, type ApiKeyEvidence } from '../api-keys/api-key-admission.js'
import type { PrivilegedAdmission } from '../auth/privileged-admission.service.js'

export interface InvitationActor {
  readonly principal: Readonly<RequestPrincipal>
  readonly admission: PrivilegedAdmission
  readonly key?: ApiKeyEvidence
}
const registered = new WeakSet<object>()

/** Request-only evidence survives effective-principal cloning in auth admission. */
export function invitationActor(request: {
  user?: RequestPrincipal
  privilegedAdmission?: PrivilegedAdmission
}): InvitationActor {
  const { user, privilegedAdmission: admission } = request
  if (
    !user ||
    !admission ||
    admission.principal !== user ||
    admission.authenticated.sub !== user.sub ||
    admission.authenticated.type !== user.type
  )
    throw new ForbiddenException()
  const actor = Object.freeze({
    principal: Object.freeze({
      ...user,
      scopes: user.scopes && (Object.freeze([...user.scopes]) as unknown as string[]),
    }),
    admission,
    ...(user.type === 'api_key' && { key: apiKeyAdmission(request, admission.authenticated) }),
  })
  registered.add(actor)
  return actor
}

export function assertInvitationActor(actor: InvitationActor): void {
  if (!registered.has(actor)) throw new ForbiddenException('Verified invitation actor required')
}

// The frozen invitation snapshot carries no browser proof. Only the admitted object does.
export function invitationBrowserPrincipal(actor: InvitationActor): RequestPrincipal {
  assertInvitationActor(actor)
  const { principal } = actor.admission
  if (
    principal.sub !== actor.principal.sub ||
    principal.type !== actor.principal.type ||
    principal.organizationId !== actor.principal.organizationId
  )
    throw new ForbiddenException()
  return principal
}

export const CurrentInvitationActor = createParamDecorator(
  (_: unknown, execution: ExecutionContext): InvitationActor =>
    invitationActor(execution.switchToHttp().getRequest())
)
