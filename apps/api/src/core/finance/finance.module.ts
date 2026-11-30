import { Module } from '@nestjs/common'

import { PrismaModule } from '../../prisma/index.js'
import { OrganizationsModule } from '../organizations/organizations.module.js'

import { FinanceOperationsController } from './finance-operations.controller.js'
import { FinanceOperationsService } from './finance-operations.service.js'

@Module({
  imports: [PrismaModule, OrganizationsModule],
  controllers: [FinanceOperationsController],
  providers: [FinanceOperationsService],
})
export class FinanceModule {}
