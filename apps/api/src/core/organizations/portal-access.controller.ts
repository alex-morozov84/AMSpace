import { Controller, Get, Header } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import { AuthType, portalAccessSchema } from '@amcore/shared'

import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { PRIVATE_NO_STORE_HEADERS, SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { PortalAccessService } from './portal-access.service.js'

class PortalAccessDto extends createSchemaDto(portalAccessSchema) {}

@ApiTags('portal')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@Controller('portal')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class PortalAccessController {
  constructor(private readonly access: PortalAccessService) {}

  @Get('access')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({ summary: 'Read the current account’s access to AMSpace applications' })
  @SchemaResponse({ type: PortalAccessDto, status: 200 })
  read(@CurrentUser('sub') userId: string): Promise<PortalAccessDto> {
    return this.access.read(userId)
  }
}
