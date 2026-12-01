import { Body, Controller, Get, Header, Put } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

import {
  AuthType,
  financeSaveTripSchema,
  financeTripListSchema,
  financeTripSchema,
} from '@amcore/shared'

import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { PRIVATE_NO_STORE_HEADERS, SchemaResponse } from '../../common/schemas/schema-response.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { FinanceTripsService } from './finance-trips.service.js'

class TripDto extends createSchemaDto(financeTripSchema) {}
class SaveTripDto extends createSchemaDto(financeSaveTripSchema) {}
class TripListDto extends createSchemaDto(financeTripListSchema) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@Controller('finance/trips')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceTripsController {
  constructor(private readonly trips: FinanceTripsService) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiResponse({ status: 200, headers: PRIVATE_NO_STORE_HEADERS })
  @ApiOperation({ summary: 'List personal trips with the total of their linked expenses' })
  @SchemaResponse({ type: TripListDto, status: 200 })
  list(@CurrentUser('sub') ownerId: string): Promise<TripListDto> {
    return this.trips.list(ownerId)
  }

  @Put()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Save a personal trip with calendar dates' })
  @SchemaResponse({ type: TripDto, status: 200 })
  save(
    @CurrentUser('sub') ownerId: string,
    @Body({ schema: SaveTripDto.schema }) trip: SaveTripDto
  ): Promise<TripDto> {
    return this.trips.save(ownerId, trip)
  }
}
