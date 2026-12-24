import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeCatalogEntryEditSchema,
  financeCatalogEntryInputSchema,
  financeCatalogLinkInputSchema,
  financeCatalogRecentSchema,
  financeCatalogSearchPageSchema,
  financeCatalogSearchSchema,
  financeCategoryGroupDeleteSchema,
  financeCategoryGroupInputSchema,
  financeCategoryGroupQuerySchema,
  financeCategoryGroupSchema,
  financeCategoryGroupsSchema,
} from '@amcore/shared'

import { ApiQuerySchema } from '../../common/schemas/api-query-schema.js'
import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { FinanceCatalogManagementService } from './finance-catalog-management.service.js'

class RecentDto extends createSchemaDto(financeCatalogRecentSchema) {}
class SearchDto extends createSchemaDto(financeCatalogSearchSchema) {}
class SearchPageDto extends createSchemaDto(financeCatalogSearchPageSchema) {}
class GroupsDto extends createSchemaDto(financeCategoryGroupsSchema) {}
class GroupDto extends createSchemaDto(financeCategoryGroupSchema) {}
class GroupDeleteDto extends createSchemaDto(financeCategoryGroupDeleteSchema) {}
class GroupQueryDto extends createSchemaDto(financeCategoryGroupQuerySchema) {}
class GroupInputDto extends createSchemaDto(financeCategoryGroupInputSchema) {}
class EntryInputDto extends createSchemaDto(financeCatalogEntryInputSchema) {}
class EntryEditDto extends createSchemaDto(financeCatalogEntryEditSchema) {}
class LinkDto extends createSchemaDto(financeCatalogLinkInputSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 400, description: 'Invalid catalog input or association' })
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@ApiResponse({ status: 404, description: 'Personal catalog entry or group not found' })
@ApiResponse({ status: 409, description: 'Catalog state conflicts with the request' })
@Controller('finance/catalog')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceCatalogManagementController {
  constructor(private readonly catalog: FinanceCatalogManagementService) {}

  @Get('entries')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Search personal catalog entries',
    description:
      'Returns active entries by default. Use archived=true for archived entries or archived=all for both.',
  })
  @ApiQuerySchema(SearchDto.schema)
  @SchemaResponse({ type: SearchPageDto, status: 200 })
  search(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: SearchDto.schema }) input: SearchDto
  ): Promise<SearchPageDto> {
    return this.catalog.search(ownerId, input)
  }

  @Get('recent')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List recent active expense categories and payment places' })
  @SchemaResponse({ type: RecentDto, status: 200 })
  recent(@CurrentUser('sub') ownerId: string): Promise<RecentDto> {
    return this.catalog.recent(ownerId)
  }

  @Get('groups')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List personal category groups by kind (defaults to expense)' })
  @ApiQuerySchema(GroupQueryDto.schema)
  @SchemaResponse({ type: GroupsDto, status: 200 })
  groups(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: GroupQueryDto.schema }) input: GroupQueryDto
  ): Promise<GroupsDto> {
    return this.catalog.groups(ownerId, input.kind)
  }

  @Put('groups')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Create or update a personal category group (defaults to expense)' })
  @SchemaResponse({ type: GroupDto, status: 200 })
  setGroup(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: GroupInputDto.schema }) input: GroupInputDto
  ): Promise<GroupDto> {
    return this.catalog.setGroup(ownerId, input)
  }

  @Delete('groups')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Delete a group by kind (defaults to expense) and detach its categories',
  })
  @ApiQuerySchema(GroupDeleteDto.schema)
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Catalog updated' })
  removeGroup(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: GroupDeleteDto.schema }) input: GroupDeleteDto
  ): Promise<void> {
    return this.catalog.removeGroup(ownerId, input.id, input.kind)
  }

  @Post('entries')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Create a personal catalog entry' })
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Catalog updated' })
  createEntry(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: EntryInputDto.schema }) input: EntryInputDto
  ): Promise<void> {
    return this.catalog.createEntry(ownerId, input)
  }

  @Patch('entries')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Edit, favorite, archive, restore or move a personal catalog entry' })
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Catalog updated' })
  editEntry(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: EntryEditDto.schema }) input: EntryEditDto
  ): Promise<void> {
    return this.catalog.editEntry(ownerId, input)
  }

  @Put('links')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Set a personal category and payment place association' })
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Catalog updated' })
  setLink(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: LinkDto.schema }) input: LinkDto
  ): Promise<void> {
    return this.catalog.setLink(ownerId, input)
  }
}
