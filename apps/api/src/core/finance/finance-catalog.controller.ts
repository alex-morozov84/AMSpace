import { Body, Controller, Get, Header, Put } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import { AuthType, financeCatalogChoiceSchema, financeCatalogSchema } from '@amcore/shared'

import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { FinanceCatalogService } from './finance-catalog.service.js'

class FinanceCatalogDto extends createSchemaDto(financeCatalogSchema) {}
class FinanceCatalogChoiceDto extends createSchemaDto(financeCatalogChoiceSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@Controller('finance/catalog')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceCatalogController {
  constructor(private readonly catalog: FinanceCatalogService) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List personal categories, projects and stores' })
  @SchemaResponse({ type: FinanceCatalogDto, status: 200 })
  list(@CurrentUser('sub') ownerId: string): Promise<FinanceCatalogDto> {
    return this.catalog.list(ownerId)
  }

  @Put('favorite')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Set a personal category, project or store favorite' })
  @SchemaResponse({ type: FinanceCatalogChoiceDto, status: 200 })
  favorite(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: FinanceCatalogChoiceDto.schema }) choice: FinanceCatalogChoiceDto
  ): Promise<FinanceCatalogChoiceDto> {
    return this.catalog.saveFavorite(ownerId, choice)
  }
}
