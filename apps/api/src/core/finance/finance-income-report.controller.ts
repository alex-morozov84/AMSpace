import { Controller, Get, Header, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeIncomeReportOperationsQuerySchema,
  financeIncomeReportQuerySchema,
  financeIncomeReportSchema,
  financeOperationListSchema,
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

import { FinanceIncomeReportService } from './finance-income-report.service.js'

class IncomeQueryDto extends createSchemaDto(financeIncomeReportQuerySchema) {}
class IncomeOperationsQueryDto extends createSchemaDto(financeIncomeReportOperationsQuerySchema) {}
class IncomeReportDto extends createSchemaDto(financeIncomeReportSchema) {}
class OperationListDto extends createSchemaDto(financeOperationListSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({
  status: 400,
  description: 'Invalid report parameters or more than 120 calendar months',
})
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@ApiResponse({ status: 404, description: 'Personal income group or category unavailable' })
@Controller('finance/operations/income-report')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceIncomeReportController {
  constructor(private readonly report: FinanceIncomeReportService) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({
    summary: 'Calculate income and deductions for a personal group or one of its categories',
    description:
      'The range is (after, through]. Reconciliation uses current account inclusion and keeps unassigned operations. A category selection preserves the whole group allocation base.',
  })
  @ApiQuerySchema(IncomeQueryDto.schema)
  @SchemaResponse({ type: IncomeReportDto, status: 200 })
  summary(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: IncomeQueryDto.schema }) scope: IncomeQueryDto
  ): Promise<IncomeReportDto> {
    return this.report.summary(ownerId, scope)
  }

  @Get('operations')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({
    summary: 'List the income operations contributing to a selected Moscow month',
    description:
      'A month is intersected with the original report range. Include both cursor fields for subsequent pages.',
  })
  @ApiQuerySchema(IncomeOperationsQueryDto.schema)
  @SchemaResponse({ type: OperationListDto, status: 200 })
  operations(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: IncomeOperationsQueryDto.schema }) query: IncomeOperationsQueryDto
  ): Promise<OperationListDto> {
    return this.report.operations(ownerId, query)
  }
}
