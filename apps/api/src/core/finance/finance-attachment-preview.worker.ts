import { Injectable } from '@nestjs/common'

import type { FinanceAttachment } from '../../generated/prisma/client.js'
import { MediaProcessingError, MediaService } from '../../infrastructure/media/index.js'
import { ScheduledJobExecutor } from '../../infrastructure/schedule/scheduled-job.executor.js'
import {
  failed,
  partial,
  ScheduledJob,
  type ScheduledJobResult,
  succeeded,
} from '../../infrastructure/schedule/scheduled-job.js'
import { FINANCE_ATTACHMENT_PREVIEW_JOB } from '../../infrastructure/schedule/scheduled-jobs.catalogue.js'
import { PrismaService } from '../../prisma/index.js'

import {
  financePreviewInput,
  financePreviewKeys,
  queueFinanceFileRemoval,
} from './finance-attachment-preview.js'

const MAX_ATTEMPTS = 5
const LEASE_MS = 5 * 60_000

@Injectable()
export class FinanceAttachmentPreviewWorker {
  private running = false

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly jobs: ScheduledJobExecutor
  ) {}

  @ScheduledJob(FINANCE_ATTACHMENT_PREVIEW_JOB)
  async sweep(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      await this.jobs.run(FINANCE_ATTACHMENT_PREVIEW_JOB, () => this.processBatch())
    } finally {
      this.running = false
    }
  }

  private async processBatch(): Promise<ScheduledJobResult> {
    const tasks = await this.prisma.financeAttachment.findMany({
      where: {
        state: 'ready',
        previewAfter: { lte: new Date() },
        contentType: { startsWith: 'image/' },
      },
      orderBy: [{ previewAfter: 'asc' }, { createdAt: 'asc' }, { storageKey: 'asc' }],
      take: 8,
    })
    let failures = 0
    for (const task of tasks) {
      if (!(await this.process(task))) failures += 1
    }
    const summary = { counts: { failures, selected: tasks.length }, codes: [] }
    if (!failures) return succeeded(summary)
    return failures === tasks.length
      ? failed('internal_error', summary)
      : partial('internal_error', summary)
  }

  private async process(task: FinanceAttachment): Promise<boolean> {
    const keys = financePreviewKeys(task)
    const previewAfter = new Date(Date.now() + LEASE_MS)
    const owned = { storageKey: task.storageKey, state: 'ready' as const }
    // Persist the keys before writing objects so deletion and crash recovery can find them.
    const claimed = await this.prisma.financeAttachment.updateMany({
      where: { ...owned, previewAfter: task.previewAfter },
      data: { previewKeys: keys, previewAfter, previewAttempts: { increment: 1 } },
    })
    if (!claimed.count) return true
    let previewReady = false
    let retry = false
    try {
      await this.media.processImageNow(financePreviewInput(task))
      previewReady = true
    } catch (error) {
      retry = !(error instanceof MediaProcessingError) && task.previewAttempts + 1 < MAX_ATTEMPTS
    }
    await this.prisma.$transaction(async (db) => {
      const updated = await db.financeAttachment.updateMany({
        where: { ...owned, previewAfter },
        data: {
          previewReady,
          previewAfter: retry ? new Date(Date.now() + 60_000 * (task.previewAttempts + 1)) : null,
        },
      })
      if (updated.count) {
        if (!previewReady && !retry) await queueFinanceFileRemoval(db, keys)
        return
      }
      const current = await db.financeAttachment.findUnique({
        where: { storageKey: task.storageKey },
      })
      if (!current || current.state === 'deleting') await queueFinanceFileRemoval(db, keys)
    })
    return previewReady
  }
}
