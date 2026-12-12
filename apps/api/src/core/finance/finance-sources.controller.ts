import { Body, Controller, Get, Header, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeCatalogNameKey,
  financeCatalogSearchKey,
  financeOperationIdSchema,
  financeSourceCreateSchema,
  financeSourceDetailSchema,
  financeSourceEditSchema,
  financeSourceSchema,
  financeSourceSearchSchema,
  financeSourcesSchema,
} from '@amcore/shared'

import { NotFoundException } from '../../common/exceptions/index.js'
import { ApiQuerySchema } from '../../common/schemas/api-query-schema.js'
import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { SchemaResponse } from '../../common/schemas/schema-response.js'
import { Prisma } from '../../generated/prisma/client.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { lockFinanceCatalog } from './finance-catalog-rename.js'
import { FinanceSessionService } from './finance-session.service.js'
import { sourceDetail, writeSource } from './finance-sources.js'

class SourcesDto extends createSchemaDto(financeSourcesSchema) {}
class SourceDto extends createSchemaDto(financeSourceSchema) {}
class DetailDto extends createSchemaDto(financeSourceDetailSchema) {}
class SearchDto extends createSchemaDto(financeSourceSearchSchema) {}
class SourceIdDto extends createSchemaDto(financeOperationIdSchema) {}
class CreateSourceDto extends createSchemaDto(financeSourceCreateSchema) {}
const EditSourceDto = createSchemaDto(financeSourceEditSchema, 'EditSourceDto')

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance access required' })
@ApiResponse({ status: 400, description: 'Invalid source parameters' })
@Controller('finance/sources')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceSourcesController {
  constructor(private readonly session: FinanceSessionService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({
    summary: 'Search personal income sources, favorites first, without contact details',
  })
  @ApiQuerySchema(SearchDto.schema)
  @ApiResponse({ status: 404, description: 'Unknown cursor' })
  @SchemaResponse({ type: SourcesDto, status: 200 })
  list(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: SearchDto.schema }) input: SearchDto
  ): Promise<SourcesDto> {
    return this.session.forOwner(ownerId, async (db) => {
      const after =
        input.after &&
        (await db.financeSource.findUnique({
          where: { ownerId_id: { ownerId, id: input.after } },
          select: { nameKey: true, favorite: true },
        }))
      if (input.after && !after) throw new NotFoundException('Source cursor')
      const query = financeCatalogSearchKey(input.query ?? '')
      const cursor = after
        ? Prisma.sql`AND (NOT favorite,"nameKey") > (${!after.favorite},${after.nameKey})`
        : Prisma.empty
      const rows = await db.$queryRaw<SourceDto[]>`
 SELECT id,name,favorite,archived FROM finance.sources WHERE "ownerId"=${ownerId}
 AND archived=${input.archived === 'true'} AND strpos(replace("nameKey",'ё','е'),${query})>0
 ${cursor} ORDER BY favorite DESC,"nameKey" LIMIT 31`
      const exact = input.query
        ? await db.financeSource.findUnique({
            where: { ownerId_nameKey: { ownerId, nameKey: financeCatalogNameKey(input.query) } },
            select: { id: true },
          })
        : null
      return {
        items: rows.slice(0, 30),
        next: rows.length > 30 ? rows[29]?.id : undefined,
        exact: Boolean(exact),
      }
    })
  }

  @Get(':id')
  @ApiParam({ name: 'id', required: true, schema: { type: 'string', format: 'uuid' } })
  @Header('Cache-Control', 'private, no-store')
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({ summary: 'Read a personal source including private contacts and linked payee' })
  @ApiResponse({ status: 404, description: 'Source unavailable' })
  @SchemaResponse({ type: DetailDto, status: 200 })
  detail(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: SourceIdDto.schema }) { id }: SourceIdDto
  ): Promise<DetailDto> {
    return this.session.forOwner(ownerId, (db) => sourceDetail(db, ownerId, id))
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({ summary: 'Create a personal income source with optional contact details' })
  @ApiResponse({ status: 409, description: 'Duplicate name or unavailable payee' })
  @SchemaResponse({ type: SourceDto, status: 201 })
  create(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: CreateSourceDto.schema }) input: CreateSourceDto
  ): Promise<SourceDto> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      return writeSource(db, ownerId, input)
    })
  }

  @Patch(':id')
  @ApiParam({ name: 'id', required: true, schema: { type: 'string', format: 'uuid' } })
  @Header('Cache-Control', 'private, no-store')
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({
    summary: 'Update personal source details, toggle favorite or archive and restore',
    description:
      'Omitted contacts and favorite stay unchanged. Set a contact field to null to clear it.',
  })
  @ApiResponse({ status: 409, description: 'Name, payee link or rename impact changed' })
  @ApiResponse({ status: 404, description: 'Source unavailable' })
  @SchemaResponse({ type: SourceDto, status: 200 })
  edit(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: SourceIdDto.schema }) { id }: SourceIdDto,
    @Body({ schema: EditSourceDto.schema }) input: InstanceType<typeof EditSourceDto>
  ): Promise<SourceDto> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      return writeSource(db, ownerId, input, id)
    })
  }
}
