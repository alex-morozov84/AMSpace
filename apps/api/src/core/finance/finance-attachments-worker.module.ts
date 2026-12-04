import { Injectable, Module } from '@nestjs/common'

import { MediaModule } from '../../infrastructure/media/index.js'
import { ScheduledJobExecutor } from '../../infrastructure/schedule/scheduled-job.executor.js'
import {
  failed,
  partial,
  ScheduledJob,
  succeeded,
} from '../../infrastructure/schedule/scheduled-job.js'
import { FINANCE_ATTACHMENT_CLEANUP_JOB } from '../../infrastructure/schedule/scheduled-jobs.catalogue.js'
import { ScheduledJobsModule } from '../../infrastructure/schedule/scheduled-jobs.module.js'
import { StorageModule, StorageService } from '../../infrastructure/storage/index.js'
import { PrismaModule, PrismaService } from '../../prisma/index.js'

import { FinanceAttachmentPreviewWorker } from './finance-attachment-preview.worker.js'

@Injectable()
export class FinanceAttachmentCleanup {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly jobs: ScheduledJobExecutor
  ) {}

  @ScheduledJob(FINANCE_ATTACHMENT_CLEANUP_JOB)
  async sweep(): Promise<void> {
    await this.jobs.run(FINANCE_ATTACHMENT_CLEANUP_JOB, async () => {
      const tasks = await this.prisma.financeAttachmentRemoval.findMany({
        where: { removedAt: { lte: new Date(Date.now() - 60_000) } },
        orderBy: [{ removedAt: 'asc' }, { storageKey: 'asc' }],
        take: 50,
      })
      let removed = 0
      for (const { storageKey, removedAt } of tasks) {
        try {
          await this.storage.delete(storageKey)
          await this.prisma.financeAttachmentRemoval.deleteMany({
            where: { storageKey, removedAt },
          })
          removed += 1
        } catch {
          await this.prisma.financeAttachmentRemoval.updateMany({
            where: { storageKey, removedAt },
            data: { removedAt: new Date() },
          })
        }
      }
      const failures = tasks.length - removed
      const summary = { counts: { removed, failures }, codes: [] }
      if (!failures) return succeeded(summary)
      return removed
        ? partial('storage_cleanup_failed', summary)
        : failed('storage_cleanup_failed', summary)
    })
  }
}

@Module({
  imports: [PrismaModule, StorageModule, MediaModule, ScheduledJobsModule],
  providers: [FinanceAttachmentCleanup, FinanceAttachmentPreviewWorker],
})
export class FinanceAttachmentsWorkerModule {}
