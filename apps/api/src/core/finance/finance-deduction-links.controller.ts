import { Body, Controller, Get, Header, Put } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeDeductionLinkCommandSchema,
  financeDeductionLinkSchema,
  financeDeductionLinksSchema,
} from '@amcore/shared'

import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { PRIVATE_NO_STORE_HEADERS, SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { FinanceDeductionLinksService } from './finance-deduction-links.service.js'

class LinkDto extends createSchemaDto(financeDeductionLinkSchema) {}
class LinksDto extends createSchemaDto(financeDeductionLinksSchema) {}
class LinkCommandDto extends createSchemaDto(financeDeductionLinkCommandSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@Controller('finance/catalog/deduction-links')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceDeductionLinksController {
  constructor(private readonly links: FinanceDeductionLinksService) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({
    summary: 'List personal report deduction links and target names, including archived categories',
  })
  @SchemaResponse({ type: LinksDto, status: 200 })
  list(@CurrentUser('sub') ownerId: string): Promise<LinksDto> {
    return this.links.list(ownerId)
  }

  @Put()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({
    summary: 'Set or remove a personal deduction link after acknowledging historical recalculation',
    description:
      'Use target=null to remove the link. Supply the currently observed target as expectedTarget.',
  })
  @ApiResponse({ status: 400, description: 'Invalid link command or missing acknowledgement' })
  @ApiResponse({ status: 404, description: 'Personal category or income group unavailable' })
  @ApiResponse({
    status: 409,
    description: 'Link changed or a new assignment uses an archived category',
  })
  @SchemaResponse({ type: LinkDto, status: 200 })
  set(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: LinkCommandDto.schema }) command: LinkCommandDto
  ): Promise<LinkDto> {
    return this.links.set(ownerId, command)
  }
}
