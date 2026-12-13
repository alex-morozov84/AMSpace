import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeCreateOperationSchema,
  financeFilterOptionsSchema,
  financeMonthlyReportSchema,
  financeOperationFiltersSchema,
  financeOperationIdSchema,
  financeOperationInputSchema,
  financeOperationListQuerySchema,
  financeOperationListSchema,
  financeOperationRepresentationSchema,
  financeOperationSchema,
  financeTotalsSchema,
} from '@amcore/shared'

import { ApiQuerySchema } from '../../common/schemas/api-query-schema.js'
import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { PRIVATE_NO_STORE_HEADERS, SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { FinanceOperationsService } from './finance-operations.service.js'
import { FinanceReportsService } from './finance-reports.service.js'

class CreateOperationDto extends createSchemaDto(financeCreateOperationSchema) {}
class UpdateOperationDto extends createSchemaDto(financeOperationInputSchema) {}
class OperationDto extends createSchemaDto(financeOperationSchema) {}
class OperationListDto extends createSchemaDto(financeOperationListSchema) {}
class OperationListQueryDto extends createSchemaDto(financeOperationListQuerySchema) {}
class FinanceFilterOptionsDto extends createSchemaDto(financeFilterOptionsSchema) {}
class FinanceTotalsDto extends createSchemaDto(financeTotalsSchema) {}
class FinanceMonthlyReportDto extends createSchemaDto(financeMonthlyReportSchema) {}
class FinanceFiltersDto extends createSchemaDto(financeOperationFiltersSchema) {}
class OperationRepresentationDto extends createSchemaDto(financeOperationRepresentationSchema) {}
class OperationIdDto extends createSchemaDto(financeOperationIdSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@Controller('finance/operations')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceOperationsController {
  constructor(
    private readonly operations: FinanceOperationsService,
    private readonly reports: FinanceReportsService
  ) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({
    summary: 'List the current account’s finance operations',
    description:
      'Set includeTags=true for tags. Set reconciliation=true to omit accounts excluded from the total and keep unassigned rows.',
  })
  @ApiQuerySchema(FinanceFiltersDto.schema)
  @ApiQuery({
    name: 'includeTags',
    enum: ['true'],
    required: false,
    description:
      'Include assigned tags in operation rows. Omit for clients using the original response schema.',
  })
  @ApiQuery({
    name: 'includeSource',
    enum: ['true'],
    required: false,
    description: 'Include income source id and name only.',
  })
  @ApiQuery({ name: 'before', schema: { type: 'string', format: 'date-time' }, required: false })
  @ApiQuery({ name: 'beforeId', schema: { type: 'string', format: 'uuid' }, required: false })
  @SchemaResponse({ type: OperationListDto, status: 200 })
  list(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: OperationListQueryDto.schema }) query: OperationListQueryDto
  ): Promise<OperationListDto> {
    return this.operations.list(ownerId, query)
  }

  @Get('filter-options')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'List categories present in personal operations',
    description:
      'reconciliation=true includes unassigned operations and accounts included in totals.',
  })
  @SchemaResponse({ type: FinanceFilterOptionsDto, status: 200 })
  options(@CurrentUser('sub') ownerId: string): Promise<FinanceFilterOptionsDto> {
    return this.reports.filterOptions(ownerId)
  }

  @Get('totals')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Calculate exact totals for all matching personal operations',
    description:
      'reconciliation=true includes unassigned operations and accounts included in totals.',
  })
  @ApiQuerySchema(FinanceFiltersDto.schema)
  @SchemaResponse({ type: FinanceTotalsDto, status: 200 })
  totals(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: FinanceFiltersDto.schema }) filters: FinanceFiltersDto
  ): Promise<FinanceTotalsDto> {
    return this.reports.totals(ownerId, filters)
  }

  @Get('monthly-report')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Aggregate matching personal operations by Moscow calendar month',
    description:
      'reconciliation=true includes unassigned operations and accounts included in totals.',
  })
  @ApiQuerySchema(FinanceFiltersDto.schema)
  @SchemaResponse({ type: FinanceMonthlyReportDto, status: 200 })
  monthly(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: FinanceFiltersDto.schema }) filters: FinanceFiltersDto
  ): Promise<FinanceMonthlyReportDto> {
    return this.reports.monthly(ownerId, filters)
  }

  @Post()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Create a finance operation with a client-generated identifier',
    description:
      'For income, source accepts an existing id or a new name. Omit to preserve or send null to clear. Set includeSource=true for the source id and name. Unavailable tag IDs are skipped. The response includes assigned tags when the request supplies tags or includeTags=true. An identical retry returns the saved operation.',
  })
  @ApiResponse({
    status: 409,
    description:
      'Source conflict, identifier used with different operation data, or trip linked to income',
  })
  @ApiResponse({ status: 404, description: 'Operation already deleted or trip unavailable' })
  @ApiQuerySchema(OperationRepresentationDto.schema)
  @SchemaResponse({ type: OperationDto, status: 201 })
  create(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: OperationRepresentationDto.schema }) query: OperationRepresentationDto,
    @Body({ schema: CreateOperationDto.schema }) body: CreateOperationDto
  ): Promise<OperationDto> {
    return this.operations.create(
      ownerId,
      body,
      query.includeTags === 'true',
      query.includeSource === 'true'
    )
  }

  @Patch(':id')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Update the current account’s finance operation',
    description:
      'Omit tags to preserve existing assignments. Set includeTags=true to return assigned tags independently of the update. Send an empty array to clear assignments. For income, source accepts an existing id or a new name. Omit to preserve or send null to clear. Set includeSource=true for the source id and name. Unavailable tag IDs are skipped.',
  })
  @ApiResponse({ status: 404, description: 'Finance operation unavailable or trip unavailable' })
  @ApiResponse({ status: 409, description: 'Source conflict or trip linked to income' })
  @ApiQuerySchema(OperationRepresentationDto.schema)
  @SchemaResponse({ type: OperationDto, status: 200 })
  update(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: OperationIdDto.schema }) params: OperationIdDto,
    @Query({ schema: OperationRepresentationDto.schema }) query: OperationRepresentationDto,
    @Body({ schema: UpdateOperationDto.schema }) body: UpdateOperationDto
  ): Promise<OperationDto> {
    return this.operations.update(
      ownerId,
      params.id,
      body,
      query.includeTags === 'true',
      query.includeSource === 'true'
    )
  }

  @Delete(':id')
  @HttpCode(204)
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Delete the current account’s finance operation' })
  @ApiResponse({ status: 404, description: 'Finance operation unavailable' })
  @ApiResponse({ status: 204, description: 'Finance operation deleted' })
  remove(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: OperationIdDto.schema }) params: OperationIdDto
  ): Promise<void> {
    return this.operations.remove(ownerId, params.id)
  }
}
