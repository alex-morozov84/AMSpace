import { jest } from '@jest/globals'

import { sourceKey } from '../src/core/numismatics/photos'
import { PhotoWorker } from '../src/core/numismatics/photos-worker.module'
import { MediaService } from '../src/infrastructure/media/index'
import type { ScheduledJobExecutor } from '../src/infrastructure/schedule/scheduled-job.executor'
import { StorageService } from '../src/infrastructure/storage/index'

import type { E2ETestContext } from './helpers'

// Stop deletion mid-flight while the client tries to change its final selection.
export async function checkCleanup(
  ctx: E2ETestContext,
  ownerId: string,
  id: string,
  retry: () => Promise<unknown>
): Promise<void> {
  const storage = ctx.app.get(StorageService)
  const jobs = {
    run: async (_job: unknown, task: () => Promise<unknown>) => {
      await task()
    },
  }
  const worker = new PhotoWorker(
    ctx.prisma,
    storage,
    ctx.app.get(MediaService),
    jobs as ScheduledJobExecutor
  )
  const where = { ownerId_id: { ownerId, id } }
  let rejected = false
  const remove = jest.spyOn(storage, 'delete').mockImplementationOnce(async () => {
    await retry()
    rejected = true
    throw new Error('Temporary outage')
  })
  try {
    await Promise.all([worker.sweep(), worker.sweep()])
    expect(rejected).toBe(true)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith(sourceKey(ownerId, id))
    expect(await ctx.prisma.coinPhoto.findUnique({ where })).toMatchObject({ state: 'discard' })
    await ctx.prisma.coinPhoto.update({ where, data: { retryAt: new Date(0) } })
    await worker.sweep()
    expect(remove).toHaveBeenCalledTimes(2)
    expect(await ctx.prisma.coinPhoto.findUnique({ where })).toMatchObject({ state: 'removed' })
  } finally {
    remove.mockRestore()
  }
}
