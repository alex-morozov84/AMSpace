import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Query,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeCatalogNameKey,
  financeCatalogSearchKey,
  financeOperationIdSchema,
  financeTagSchema,
  financeTagSearchSchema,
  financeTagsSchema,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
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

class TagsDto extends createSchemaDto(financeTagsSchema) {}
class TagDto extends createSchemaDto(financeTagSchema) {}
class TagNameDto extends createSchemaDto(financeTagSchema.pick({ name: true })) {}
class TagSearchDto extends createSchemaDto(financeTagSearchSchema) {}
class TagIdDto extends createSchemaDto(financeOperationIdSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@Controller('finance/tags')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceTagsController {
  constructor(private readonly session: FinanceSessionService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({ summary: 'Search personal operation tags by name' })
  @ApiQuerySchema(TagSearchDto.schema)
  @ApiResponse({ status: 404, description: 'Pagination cursor is no longer available' })
  @SchemaResponse({ type: TagsDto, status: 200 })
  list(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: TagSearchDto.schema }) input: TagSearchDto
  ): Promise<TagsDto> {
    return this.session.forOwner(ownerId, async (db) => {
      if (input.id)
        return {
          items: await db.financeTag.findMany({
            where: { ownerId, id: { in: [input.id].flat() } },
            select: { id: true, name: true },
            orderBy: { nameKey: 'asc' },
          }),
        }
      const after =
        input.after &&
        (await db.financeTag.findUnique({
          where: { ownerId_id: { ownerId, id: input.after } },
          select: { nameKey: true },
        }))
      if (input.after && !after) throw new NotFoundException('Finance tag cursor')
      const query = financeCatalogSearchKey(input.query ?? '')
      const position = after ? Prisma.sql`AND "nameKey" > ${after.nameKey}` : Prisma.empty
      const limit = 30
      const rows = await db.$queryRaw<TagDto[]>`
        SELECT "id", "name" FROM "finance"."tags"
        WHERE "ownerId" = ${ownerId}
          AND strpos(replace("nameKey", 'ё', 'е'), ${query}) > 0
          ${position}
        ORDER BY "nameKey" LIMIT ${limit + 1}
      `
      const items = rows.slice(0, limit)
      const exact = input.query
        ? await db.financeTag.findUnique({
            where: { ownerId_nameKey: { ownerId, nameKey: financeCatalogNameKey(input.query) } },
            select: { id: true },
          })
        : null
      return {
        items,
        next: rows.length > limit ? items.at(-1)?.id : undefined,
        exact: exact ? true : undefined,
      }
    })
  }

  @Patch(':id')
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({ summary: 'Rename a tag across personal operations' })
  @ApiResponse({ status: 404, description: 'Tag not found' })
  @ApiResponse({ status: 409, description: 'A tag already has this name' })
  @SchemaResponse({ type: TagDto, status: 200 })
  rename(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: TagIdDto.schema }) { id }: TagIdDto,
    @Body({ schema: TagNameDto.schema }) { name }: TagNameDto
  ): Promise<TagDto> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      const nameKey = financeCatalogNameKey(name)
      const duplicate = await db.financeTag.findUnique({
        where: { ownerId_nameKey: { ownerId, nameKey } },
      })
      if (duplicate && duplicate.id !== id)
        throw new ConflictException('Finance tag already exists')
      const [tag] = await db.financeTag.updateManyAndReturn({
        where: { ownerId, id },
        data: { name, nameKey },
        select: { id: true, name: true },
      })
      if (!tag) throw new NotFoundException('Finance tag')
      return tag
    })
  }

  @Delete(':id')
  @HttpCode(204)
  @RequestContextPolicy({ kind: 'personal' })
  @ApiOperation({ summary: 'Delete a tag and detach it from personal operations' })
  @ApiResponse({ status: 204, description: 'Tag deleted' })
  @ApiResponse({ status: 404, description: 'Tag not found' })
  async remove(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: TagIdDto.schema }) { id }: TagIdDto
  ): Promise<void> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      const result = await db.financeTag.deleteMany({ where: { ownerId, id } })
      if (!result.count) throw new NotFoundException('Finance tag')
    })
  }
}
