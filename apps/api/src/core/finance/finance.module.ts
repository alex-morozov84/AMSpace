import { Module } from '@nestjs/common'

import { StorageModule } from '../../infrastructure/storage/index.js'
import { PrismaModule } from '../../prisma/index.js'
import { OrganizationsModule } from '../organizations/organizations.module.js'

import { FinanceAttachmentsController } from './finance-attachments.controller.js'
import { FinanceAttachmentsService } from './finance-attachments.service.js'
import { FinanceBalancesController } from './finance-balances.controller.js'
import { FinanceBalancesService } from './finance-balances.service.js'
import { FinanceCatalogController } from './finance-catalog.controller.js'
import { FinanceCatalogService } from './finance-catalog.service.js'
import { FinanceCatalogManagementController } from './finance-catalog-management.controller.js'
import { FinanceCatalogManagementService } from './finance-catalog-management.service.js'
import { FinanceComparisonService } from './finance-comparison.service.js'
import { FinanceDeductionLinksController } from './finance-deduction-links.controller.js'
import { FinanceDeductionLinksService } from './finance-deduction-links.service.js'
import { FinanceIncomeReportController } from './finance-income-report.controller.js'
import { FinanceIncomeReportService } from './finance-income-report.service.js'
import { FinanceOperationsController } from './finance-operations.controller.js'
import { FinanceOperationsService } from './finance-operations.service.js'
import { FinanceReportsService } from './finance-reports.service.js'
import { FinanceSessionService } from './finance-session.service.js'
import { FinanceSourcesController } from './finance-sources.controller.js'
import { FinanceTagsController } from './finance-tags.controller.js'
import { FinanceTripsController } from './finance-trips.controller.js'
import { FinanceTripsService } from './finance-trips.service.js'

@Module({
  imports: [PrismaModule, OrganizationsModule, StorageModule],
  controllers: [
    FinanceOperationsController,
    FinanceIncomeReportController,
    FinanceDeductionLinksController,
    FinanceBalancesController,
    FinanceTripsController,
    FinanceTagsController,
    FinanceSourcesController,
    FinanceAttachmentsController,
    FinanceCatalogController,
    FinanceCatalogManagementController,
  ],
  providers: [
    FinanceOperationsService,
    FinanceBalancesService,
    FinanceComparisonService,
    FinanceSessionService,
    FinanceTripsService,
    FinanceAttachmentsService,
    FinanceCatalogService,
    FinanceCatalogManagementService,
    FinanceReportsService,
    FinanceIncomeReportService,
    FinanceDeductionLinksService,
  ],
})
export class FinanceModule {}
