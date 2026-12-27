import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { PrismaPg } from '@prisma/adapter-pg'

import { sourceKey } from '../src/core/numismatics/photos'
import { snapshot } from '../src/core/numismatics/snapshot'
import { readPortalAccess } from '../src/core/organizations/portal-access.service'
import { PrismaClient } from '../src/generated/prisma/client'
import { StorageService } from '../src/infrastructure/storage/index'
import { LocalStorageProvider } from '../src/infrastructure/storage/providers/local-storage.provider'

import type { E2ETestContext } from './helpers'

// No writes to the archive between reading the objects and taking the dump.
export async function restoreCoins(
  ctx: E2ETestContext,
  owner: string,
  guest: string,
  org: string
): Promise<void> {
  const storage = ctx.app.get(StorageService)
  const files = await ctx.prisma.coinPhoto.findMany({
    where: { ownerId: owner, state: 'attached' },
  })
  const expected = await snapshot(ctx.prisma, owner)
  const backup = await Promise.all(
    files.map(async (f) => {
      const key = sourceKey(owner, f.id)
      return { key, body: await storage.download(key), contentType: 'image/' + f.format }
    })
  )
  const postgres = ctx.postgresContainer
  for (const cmd of [
    ['pg_dump', '-U', 'test', '-Fc', '-f', '/tmp/coins.dump', 'amcore_test'],
    ['createdb', '-U', 'test', 'restored'],
    ['pg_restore', '-U', 'test', '--exit-on-error', '-d', 'restored', '/tmp/coins.dump'],
  ]) {
    const result = await postgres.exec(cmd)
    expect(result.exitCode).toBe(0)
  }
  const url = new URL(postgres.getConnectionUri())
  url.pathname = '/restored'
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) })
  const root = await mkdtemp(join(tmpdir(), 'coin-restore-'))
  try {
    const restored = new LocalStorageProvider({ root })
    for (const file of backup) await restored.upload(file)
    const archive = await db.coinArchive.findUniqueOrThrow({ where: { singleton: 1 } })
    expect(archive.ownerId).toBe(owner)
    expect((await readPortalAccess(db, org, guest)).apps).toContain('numismatics')
    expect(archive.ownerId).not.toBe(guest)
    expect(await snapshot(db, owner)).toEqual(expected)
    for (const f of await db.coinPhoto.findMany({ where: { state: 'attached' } })) {
      const bytes = await restored.download(sourceKey(f.ownerId, f.id))
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(f.hash)
    }
  } finally {
    await db.$disconnect()
    await rm(root, { recursive: true, force: true })
  }
}
