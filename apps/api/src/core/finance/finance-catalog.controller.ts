import { Body, Controller, Get, Header, HttpCode, Post, Put } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeCatalogChoiceSchema,
  financeCatalogRenameCommandSchema,
  financeCatalogRenameImpactSchema,
  financeCatalogRenameSchema,
  financeCatalogSchema,
} from '@amcore/shared'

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

class RenameDto extends createSchemaDto(financeCatalogRenameSchema) {}
class RenameCommandDto extends createSchemaDto(financeCatalogRenameCommandSchema) {}
class RenameImpactDto extends createSchemaDto(financeCatalogRenameImpactSchema) {}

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
  @ApiOperation({
    summary: 'List personal expense and income categories and payees with category associations',
  })
  @SchemaResponse({ type: FinanceCatalogDto, status: 200 })
  list(@CurrentUser('sub') ownerId: string): Promise<FinanceCatalogDto> {
    return this.catalog.list(ownerId)
  }

  @Put('favorite')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Set a personal favorite, optionally within an expense category' })
  @ApiResponse({
    status: 409,
    description: 'Catalog entry is archived or the category link was removed',
  })
  @SchemaResponse({ type: FinanceCatalogChoiceDto, status: 200 })
  favorite(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: FinanceCatalogChoiceDto.schema }) choice: FinanceCatalogChoiceDto
  ): Promise<FinanceCatalogChoiceDto> {
    return this.catalog.saveFavorite(ownerId, choice)
  }
  @Post('rename/preview')
  @HttpCode(200)
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Preview a personal catalog rename or merge' })
  @ApiResponse({ status: 404, description: 'Catalog entry not found' })
  @ApiResponse({ status: 409, description: 'Archived target or incompatible income source links' })
  @SchemaResponse({ type: RenameImpactDto, status: 200 })
  inspectRename(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: RenameDto.schema }) input: RenameDto
  ): Promise<RenameImpactDto> {
    return this.catalog.inspectRename(ownerId, input)
  }

  @Put('rename')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Rename or merge a personal catalog entry and update journal history' })
  @ApiResponse({ status: 404, description: 'Catalog entry not found' })
  @ApiResponse({
    status: 409,
    description:
      'Preview no longer matches journal or catalog, or a deduction link blocks the merge',
  })
  @SchemaResponse({ type: RenameImpactDto, status: 200 })
  rename(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: RenameCommandDto.schema }) input: RenameCommandDto
  ): Promise<RenameImpactDto> {
    return this.catalog.rename(ownerId, input)
  }
}
