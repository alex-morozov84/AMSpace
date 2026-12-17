import { Injectable } from '@nestjs/common'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { PrismaService } from '../../prisma/index.js'
import { PortalAccessService } from '../organizations/portal-access.service.js'

@Injectable()
export class FinanceSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly portalAccess: PortalAccessService
  ) {}

  forOwner<T>(
    ownerId: string,
    operation: (db: Prisma.TransactionClient) => Promise<T>,
    isolationLevel?: Prisma.TransactionIsolationLevel
  ): Promise<T> {
    return this.prisma.$transaction(
      async (db) => {
        if (!(await this.portalAccess.read(ownerId, db)).apps.includes('finance')) {
          throw new ForbiddenException('Finance application access is required')
        }
        return operation(db)
      },
      { isolationLevel }
    )
  }
}
