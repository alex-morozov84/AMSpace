import { jest } from '@jest/globals'

import { SystemRole } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import { principalBrowserBinding } from '../auth/mfa/mfa-principal-binding.js'
import { bindBrowserForTest } from '../organizations/staff-principal.test-support.js'

import { ArchiveService } from './archive.service.js'

function boundArchive(audience: 'product' | 'staff' | 'console') {
  const transaction = jest.fn(() => {
    throw new Error('archive transaction reached')
  })
  const archive = new ArchiveService(
    { $transaction: transaction } as never,
    {} as never,
    {} as never,
    {} as never
  )
  const original = bindBrowserForTest(
    {
      type: 'jwt',
      sub: 'owner',
      systemRole: SystemRole.User,
      browserBound: true,
    },
    audience
  )
  return { archive, transaction, original }
}

it.each(['staff', 'console'] as const)('rejects original %s sessions', async (audience) => {
  const { archive, transaction, original } = boundArchive(audience)
  await expect(async () => archive.read(original)).rejects.toThrow(ForbiddenException)
  expect(transaction).not.toHaveBeenCalled()
})

it.each(['staff', 'console', 'product'] as const)(
  'rejects a browser-bound %s copy before the archive transaction',
  async (audience) => {
    const { archive, transaction, original } = boundArchive(audience)
    const copy = { ...original }
    expect(principalBrowserBinding(original)?.audience).toBe(audience)
    expect(principalBrowserBinding(copy)).toBeNull()
    expect(copy.browserBound).toBe(true)
    await expect(async () => archive.read(copy)).rejects.toThrow(ForbiddenException)
    await expect(archive.download(copy, 'photo', 'small')).rejects.toThrow(ForbiddenException)
    expect(transaction).not.toHaveBeenCalled()
  }
)

it.each(['direct', 'product'] as const)(
  'keeps %s personal JWTs subject to normal archive access checks',
  async (source) => {
    const read = jest.fn(async () => ({ owner: true, apps: ['numismatics'] }))
    const db = { $queryRaw: async () => [] }
    const archive = new ArchiveService(
      { $transaction: (run: (tx: object) => Promise<unknown>) => run(db) } as never,
      { read } as never,
      {} as never,
      {} as never
    )
    const direct = { type: 'jwt' as const, sub: 'owner', systemRole: SystemRole.User }
    const actor =
      source === 'direct'
        ? direct
        : bindBrowserForTest({ ...direct, browserBound: true }, 'product')
    await expect(archive.read(actor)).resolves.toEqual({ exists: false, places: [], drafts: [] })
    expect(read).toHaveBeenCalledWith(actor.sub, db)
  }
)
