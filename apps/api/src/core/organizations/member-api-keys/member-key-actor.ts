import { createParamDecorator, type ExecutionContext } from '@nestjs/common'

import type { RequestPrincipal } from '@amcore/shared'

import { ForbiddenException } from '../../../common/exceptions/index.js'
import { apiKeyAdmission, type ApiKeyEvidence } from '../../api-keys/api-key-admission.js'
import type { PrivilegedAdmission } from '../../auth/privileged-admission.service.js'

export interface MemberKeyActor {
  readonly principal: Readonly<RequestPrincipal>
  readonly admission: PrivilegedAdmission
  readonly key?: ApiKeyEvidence
}
const actors = new WeakSet<object>()
export function memberKeyActor(request: {
  user?: RequestPrincipal
  privilegedAdmission?: PrivilegedAdmission
}): MemberKeyActor {
  const { user, privilegedAdmission: admission } = request
  if (
    !user ||
    !admission ||
    admission.principal !== user ||
    admission.authenticated.sub !== user.sub
  )
    throw new ForbiddenException()
  const actor = Object.freeze({
    principal: Object.freeze({ ...user }),
    admission,
    ...(user.type === 'api_key' && { key: apiKeyAdmission(request, admission.authenticated) }),
  })
  actors.add(actor)
  return actor
}
export function assertMemberKeyActor(actor: MemberKeyActor): void {
  if (!actors.has(actor)) throw new ForbiddenException()
}
// Browser evidence belongs to the admitted object, not the frozen member snapshot.
export function memberBrowserPrincipal(actor: MemberKeyActor): RequestPrincipal {
  assertMemberKeyActor(actor)
  const { principal } = actor.admission
  if (
    principal.sub !== actor.principal.sub ||
    principal.type !== actor.principal.type ||
    principal.organizationId !== actor.principal.organizationId
  )
    throw new ForbiddenException()
  return principal
}

export const CurrentMemberKeyActor = createParamDecorator(
  (_unused: unknown, context: ExecutionContext) =>
    memberKeyActor(context.switchToHttp().getRequest())
)
