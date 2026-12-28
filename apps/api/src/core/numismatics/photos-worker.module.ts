import { Injectable, Module } from '@nestjs/common'

import { MediaModule, MediaService } from '../../infrastructure/media/index.js'
import { ScheduledJobExecutor } from '../../infrastructure/schedule/scheduled-job.executor.js'
import {
  failed,
  partial,
  ScheduledJob,
  succeeded,
} from '../../infrastructure/schedule/scheduled-job.js'
import { COIN_PHOTOS_JOB } from '../../infrastructure/schedule/scheduled-jobs.catalogue.js'
import { ScheduledJobsModule } from '../../infrastructure/schedule/scheduled-jobs.module.js'
import { StorageModule, StorageService } from '../../infrastructure/storage/index.js'
import { PrismaModule, PrismaService } from '../../prisma/index.js'

import { preview, sourceKey } from './photos.js'

@Injectable()
export class PhotoWorker {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly media: MediaService,
    private readonly jobs: ScheduledJobExecutor
  ) {}
  @ScheduledJob(COIN_PHOTOS_JOB)
  async sweep(): Promise<void> {
    await this.jobs.run(COIN_PHOTOS_JOB, async () => {
      const tasks = await this.prisma.coinPhoto.findMany({
        where: {
          preview: false,
          state: { in: ['attached', 'discard'] },
          retryAt: { lte: new Date() },
        },
        orderBy: { retryAt: 'asc' },
        take: 12,
      })
      let failures = 0
      for (const { ownerId, id, state, retryAt } of tasks) {
        // Only terminal selections are eligible. No preview is generated for a discarded upload.
        const claim = await this.prisma.coinPhoto.updateMany({
          where: { ownerId, id, state, retryAt, preview: false },
          data: { retryAt: new Date(Date.now() + 300000) },
        })
        if (!claim.count) continue
        try {
          if (state === 'discard') await this.storage.delete(sourceKey(ownerId, id))
          else await this.media.processImageNow(preview(ownerId, id))
          await this.prisma.coinPhoto.update({
            where: { ownerId_id: { ownerId, id } },
            data: state === 'discard' ? { state: 'removed' } : { preview: true },
          })
        } catch {
          failures++
        }
      }
      if (!failures) return succeeded()
      return failures === tasks.length ? failed('coin_photo_failed') : partial('coin_photo_failed')
    })
  }
}
@Module({
  imports: [PrismaModule, MediaModule, StorageModule, ScheduledJobsModule],
  providers: [PhotoWorker],
})
export class PhotosWorkerModule {}
