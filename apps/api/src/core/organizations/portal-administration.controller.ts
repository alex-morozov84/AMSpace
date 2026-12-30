import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import type { RequestPrincipal } from '@amcore/shared'
import {
  AuthType,
  ORGANIZATION_CONTEXT_FAMILY,
  portalAdministrationSchema,
  portalInviteSchema,
  portalMemberGrantSchema,
} from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { PRIVATE_NO_STORE_HEADERS, SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import { RequireTeamAccess } from '../auth/decorators/require-team-access.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'
import { browserFrontendContext } from '../frontend-context/frontend-context.service.js'
import { InvitationRequestGuard } from '../invitations/invitation-request.guard.js'

import { InviteResponseDto } from './dto/index.js'
import {
  CurrentInvitationActor,
  type InvitationActor,
  invitationBrowserPrincipal,
} from './invitation-actor.js'
import { InvitationCommandService } from './invitation-command.service.js'
import { parseInvitationOperationId } from './invitation-operation.js'
import { portalRoleId } from './portal-access.service.js'
import { PortalAdministrationService } from './portal-administration.service.js'

function requireAdministrationFrontend(request: object): void {
  if (browserFrontendContext(request)?.frontend !== 'admin') throw new ForbiddenException()
}

class PortalInviteDto extends createSchemaDto(portalInviteSchema) {}
class PortalGrantDto extends createSchemaDto(portalMemberGrantSchema) {}
class PortalAdministrationDto extends createSchemaDto(portalAdministrationSchema) {}

@ApiTags('portal')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Personal AMSpace owner administration session required' })
@Auth(AuthType.Bearer)
@OrganizationContextBoundary(ORGANIZATION_CONTEXT_FAMILY)
@RequireTeamAccess('orgId')
@Controller('organizations/:orgId/portal')
export class PortalAdministrationController {
  constructor(
    private readonly portal: PortalAdministrationService,
    private readonly invitations: InvitationCommandService
  ) {}

  @Get()
  @RequestContextPolicy({ kind: 'organization', selector: { param: 'orgId' } })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({ summary: 'Read AMSpace users and invitations' })
  @SchemaResponse({ type: PortalAdministrationDto, status: 200 })
  read(
    @Param('orgId') orgId: string,
    @CurrentUser() principal: RequestPrincipal,
    @Req() request: object
  ): Promise<PortalAdministrationDto> {
    requireAdministrationFrontend(request)
    return this.portal.read(orgId, principal)
  }

  @Post('invitations')
  @UseGuards(InvitationRequestGuard)
  @RequestContextPolicy({ kind: 'organization', selector: { param: 'orgId' } })
  @HttpCode(202)
  @ApiOperation({ summary: 'Invite an account to selected AMSpace applications' })
  @ApiResponse({
    status: 409,
    description: 'An invitation already exists or the issuance conflicts',
  })
  @ApiHeader({ name: 'X-Invitation-Operation-Id', required: true })
  @SchemaResponse({ type: InviteResponseDto, status: 202 })
  async invite(
    @Param('orgId') orgId: string,
    @CurrentInvitationActor() actor: InvitationActor,
    @Body({ schema: PortalInviteDto.schema }) input: PortalInviteDto,
    @Headers('x-invitation-operation-id') operation: string,
    @Req() request: object
  ): Promise<InviteResponseDto> {
    requireAdministrationFrontend(request)
    await this.portal.authorize(orgId, invitationBrowserPrincipal(actor))
    return this.invitations.execute(
      orgId,
      {
        kind: 'create',
        frontend: 'site',
        dto: {
          email: input.email,
          roleIds: input.apps.map((app) => portalRoleId(orgId, app)),
        },
      },
      actor,
      parseInvitationOperationId(operation)
    )
  }

  @Patch('members/:userId')
  @RequestContextPolicy({ kind: 'organization', selector: { param: 'orgId' } })
  @HttpCode(204)
  @ApiOperation({ summary: 'Replace an account’s AMSpace application access' })
  @ApiResponse({ status: 204, description: 'Application access saved' })
  @ApiResponse({ status: 404, description: 'AMSpace member not found' })
  @ApiResponse({ status: 409, description: 'Organization access changed; reload before saving' })
  update(
    @Param('orgId') orgId: string,
    @Param('userId') userId: string,
    @CurrentUser() principal: RequestPrincipal,
    @Body({ schema: PortalGrantDto.schema }) input: PortalGrantDto,
    @Req() request: object
  ): Promise<void> {
    requireAdministrationFrontend(request)
    return this.portal.update(orgId, userId, input, principal)
  }
}
