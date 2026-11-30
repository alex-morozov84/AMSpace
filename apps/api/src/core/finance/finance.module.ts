import { Module } from '@nestjs/common'

import { PrismaModule } from '../../prisma/index.js'
import { OrganizationsModule } from '../organizations/organizations.module.js'

import { FinanceBalancesController } from './finance-balances.controller.js'
import { FinanceBalancesService } from './finance-balances.service.js'
import { FinanceComparisonService } from './finance-comparison.service.js'
import { FinanceOperationsController } from './finance-operations.controller.js'
import { FinanceOperationsService } from './finance-operations.service.js'
import { FinanceSessionService } from './finance-session.service.js'
import { FinanceTripsController } from './finance-trips.controller.js'
import { FinanceTripsService } from './finance-trips.service.js'

@Module({
  imports: [PrismaModule, OrganizationsModule],
  controllers: [FinanceOperationsController, FinanceBalancesController, FinanceTripsController],
  providers: [
    FinanceOperationsService,
    FinanceBalancesService,
    FinanceComparisonService,
    FinanceSessionService,
    FinanceTripsService,
  ],
})
export class FinanceModule {}
