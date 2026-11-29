import { headers } from 'next/headers'
import {
  invitationOperationIdSchema,
  inviteResponseSchema,
  isOrganizationContextId,
  portalAdministrationSchema,
  portalInviteSchema,
  portalMemberGrantSchema,
} from '@amcore/shared'
import { z } from 'zod'

import { ContextRequestError } from '@/shared/api/bff/context-errors'
import { type ContextOperation, executeContextOperation } from '@/shared/api/bff/context-executor'
import { contextRouteBody, contextRouteInput } from '@/shared/api/bff/context-route-input'
import { captureContextSession } from '@/shared/api/bff/context-session'
import { invitationRoute } from '@/shared/api/bff/invitation-route'
import { productContextDeps } from '@/shared/api/bff/product-context-deps'

import 'server-only'

function execute<T>(request: Request, id: string, operation: ContextOperation<T>) {
  if (!isOrganizationContextId(id)) throw new ContextRequestError(400, 'BAD_REQUEST')
  return executeContextOperation(
    {
      ...operation,
      path: `/api/v1/organizations/${id}/portal${operation.path}`,
      organizationId: id,
      responseBytes: 256 * 1024,
      timeoutMs: 15000,
    },
    contextRouteInput(request),
    productContextDeps(request.headers, 'admin-auth')
  )
}

export const portalAdministrationHandlers = {
  invite: (request: Request, id: string) =>
    invitationRoute(
      request,
      async () =>
        execute(request, id, {
          method: 'POST',
          path: '/invitations',
          body: portalInviteSchema.parse(await contextRouteBody(request, 4096, true)),
          invitationOperationId: invitationOperationIdSchema.parse(
            request.headers.get('x-invitation-operation-id')
          ),
          schema: inviteResponseSchema,
          successStatus: 202,
        }),
      202
    ),
  update: (request: Request, id: string, userId: string) =>
    invitationRoute(request, async () => {
      if (!isOrganizationContextId(userId)) throw new ContextRequestError(400, 'BAD_REQUEST')
      return execute(request, id, {
        method: 'PATCH',
        path: `/members/${userId}`,
        body: portalMemberGrantSchema.parse(await contextRouteBody(request, 4096, true)),
        bodyMode: 'empty',
        schema: z.object({ saved: z.literal(true) }),
        acknowledgment: { saved: true },
        successStatus: 204,
      })
    }),
}

export async function loadPortalAdministration(id: string) {
  if (!isOrganizationContextId(id)) return null
  const source = await headers()
  const deps = productContextDeps(source, 'admin-auth')
  const session = await captureContextSession(await deps.readSessionId(), deps, undefined, true)
  try {
    return await executeContextOperation(
      {
        method: 'GET',
        path: `/api/v1/organizations/${id}/portal`,
        organizationId: id,
        schema: portalAdministrationSchema,
        successStatus: 200,
        responseBytes: 256 * 1024,
      },
      { headers: source, expectedSession: session.binding },
      deps
    )
  } catch (error) {
    if (error instanceof ContextRequestError && (error.status === 403 || error.status === 404))
      return null
    throw error
  }
}
