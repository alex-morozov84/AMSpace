import { Body, Controller, Get, Header, Put, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  accountChangeSchema,
  accountDirectorySchema,
  AuthType,
  financeAccountGroupSchema,
  financeAccountSchema,
  financeBalancesSchema,
  financeComparisonQuerySchema,
  financeComparisonSchema,
  financeSnapshotSchema,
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

import { FinanceBalancesService } from './finance-balances.service.js'
import { FinanceComparisonService } from './finance-comparison.service.js'

class AccountChangeDto extends createSchemaDto(accountChangeSchema) {}
class AccountDirectoryDto extends createSchemaDto(accountDirectorySchema) {}
class FinanceAccountDto extends createSchemaDto(financeAccountSchema) {}
class FinanceAccountGroupDto extends createSchemaDto(financeAccountGroupSchema) {}
class FinanceSnapshotDto extends createSchemaDto(financeSnapshotSchema) {}
class FinanceBalancesDto extends createSchemaDto(financeBalancesSchema) {}
class FinanceComparisonQueryDto extends createSchemaDto(financeComparisonQuerySchema) {}
class FinanceComparisonDto extends createSchemaDto(financeComparisonSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@Controller('finance/balances')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceBalancesController {
  constructor(
    private readonly balances: FinanceBalancesService,
    private readonly comparison: FinanceComparisonService
  ) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({ summary: 'List personal accounts, account groups, and balance snapshots' })
  @SchemaResponse({ type: FinanceBalancesDto, status: 200 })
  list(@CurrentUser('sub') ownerId: string): Promise<FinanceBalancesDto> {
    return this.balances.list(ownerId)
  }

  @Get('directory')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Read ordered personal accounts, favorites, inclusion in totals, settings, revision and snapshots',
  })
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @SchemaResponse({ type: AccountDirectoryDto, status: 200 })
  directory(@CurrentUser('sub') ownerId: string): Promise<AccountDirectoryDto> {
    return this.balances.directory(ownerId)
  }

  @Put('directory')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Save an account, group or complete active order against the current revision',
    description:
      'Omit freeMoneyOverride to preserve the saved setting. Set it to null to use the account type default.',
  })
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiResponse({ status: 400, description: 'Invalid account settings or order' })
  @ApiResponse({ status: 404, description: 'Account group unavailable' })
  @ApiResponse({ status: 409, description: 'Stale revision, invalid membership or duplicate name' })
  @ApiResponse({ status: 503, description: 'Available funds settings are temporarily unavailable' })
  @SchemaResponse({ type: AccountDirectoryDto, status: 200 })
  change(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: AccountChangeDto.schema }) body: AccountChangeDto
  ): Promise<AccountDirectoryDto> {
    return this.balances.directory(ownerId, body)
  }

  @Get('comparison')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiResponse({ status: 404, description: 'One or more snapshots are unavailable' })
  @ApiResponse({ status: 409, description: 'Snapshots are not in chronological order' })
  @ApiOperation({
    summary:
      'Compare included balances and operations (start, end], including unassigned operations and optional adjacent differences (intervals=true)',
  })
  @ApiQuerySchema(FinanceComparisonQueryDto.schema)
  @SchemaResponse({ type: FinanceComparisonDto, status: 200 })
  compare(
    @CurrentUser('sub') ownerId: string,
    @Query({ schema: FinanceComparisonQueryDto.schema }) query: FinanceComparisonQueryDto
  ): Promise<FinanceComparisonDto> {
    return this.comparison.compare(ownerId, query.start, query.end, query.intervals === 'true')
  }

  @Put('account')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Save a personal account, its group, or its archived status' })
  @ApiResponse({ status: 404, description: 'Account group is unavailable' })
  @ApiResponse({ status: 409, description: 'Account name already in use' })
  @SchemaResponse({ type: FinanceAccountDto, status: 200 })
  saveAccount(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: FinanceAccountDto.schema }) account: FinanceAccountDto
  ): Promise<FinanceAccountDto> {
    return this.balances.saveAccount(ownerId, account)
  }

  @Put('group')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Save a personal account group' })
  @ApiResponse({ status: 409, description: 'Account group name already in use' })
  @SchemaResponse({ type: FinanceAccountGroupDto, status: 200 })
  saveGroup(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: FinanceAccountGroupDto.schema }) group: FinanceAccountGroupDto
  ): Promise<FinanceAccountGroupDto> {
    return this.balances.saveGroup(ownerId, group)
  }

  @Put('snapshot')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Save balances for the accounts present at a chosen moment' })
  @ApiResponse({ status: 404, description: 'One or more accounts are unavailable' })
  @ApiResponse({ status: 409, description: 'A snapshot already exists for this moment' })
  @SchemaResponse({ type: FinanceSnapshotDto, status: 200 })
  saveSnapshot(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: FinanceSnapshotDto.schema }) snapshot: FinanceSnapshotDto
  ): Promise<FinanceSnapshotDto> {
    return this.balances.saveSnapshot(ownerId, snapshot)
  }
}
