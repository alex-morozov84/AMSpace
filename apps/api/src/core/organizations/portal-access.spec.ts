import { Action, type RequestPrincipal, Subject, SystemRole } from '@amcore/shared'

import { assertPortalRoleChanges, portalRoleId, readPortalAccess } from './portal-access.service.js'
import { bindStaffForTest } from './staff-principal.test-support.js'

const org = 'portal-org'
const owner = portalRoleId(org, 'owner')
const finance = portalRoleId(org, 'finance')

const staff: RequestPrincipal = {
  type: 'jwt',
  sub: 'owner',
  systemRole: SystemRole.User,
}

bindStaffForTest(staff)

function membership(ids: string[], organizationId = org, withPermissions = true) {
  const subjects = (id: string) => {
    if (!withPermissions) return []
    if (id === owner) return [Subject.FinanceApp, Subject.NumismaticsApp]
    return id === finance ? [Subject.FinanceApp] : []
  }
  return {
    orgMember: {
      findUnique: jest.fn().mockResolvedValue({
        roles: ids.map((id) => ({
          role: {
            id,
            organizationId,
            isSystem: true,
            permissions: subjects(id).map((subject) => ({
              permission: {
                action: Action.Read,
                subject,
                organizationId,
                fields: [],
                inverted: false,
                conditions: null,
              },
            })),
          },
        })),
      }),
    },
  } as never
}

describe('AMSpace application access', () => {
  it('reads the current membership and applies only scoped, explicit roles', async () => {
    await expect(readPortalAccess(membership([finance, 'ADMIN']), org, 'guest')).resolves.toEqual({
      owner: false,
      apps: ['finance'],
    })
    await expect(readPortalAccess(membership([finance], 'other'), org, 'guest')).resolves.toEqual({
      owner: false,
      apps: [],
    })
    await expect(readPortalAccess(membership([owner]), org, 'owner')).resolves.toEqual({
      owner: true,
      apps: ['finance', 'numismatics'],
    })
  })

  it('requires an explicit grant even when the role remains assigned', async () => {
    await expect(
      readPortalAccess(membership([finance], org, false), org, 'guest')
    ).resolves.toEqual({
      owner: false,
      apps: [],
    })
  })

  it.each([{ ...staff }, { ...staff, staffSession: true }, { ...staff, type: 'api_key' as const }])(
    'denies the owner without a personal staff credential',
    async (actor) => {
      await expect(
        assertPortalRoleChanges(membership([owner]), org, actor, [finance])
      ).rejects.toThrow()
    }
  )

  it('allows the owner to change applications and protects the ownership grant', async () => {
    await expect(
      assertPortalRoleChanges(membership([owner]), org, staff, [finance])
    ).resolves.toBeUndefined()
    await expect(
      assertPortalRoleChanges(
        membership([finance]),
        org,
        bindStaffForTest({ ...staff, sub: 'guest' }),
        [finance]
      )
    ).rejects.toThrow()
    await expect(
      assertPortalRoleChanges(membership([owner]), 'foreign', staff, [
        portalRoleId('foreign', 'finance'),
      ])
    ).rejects.toThrow()
    await expect(
      assertPortalRoleChanges(membership([owner]), org, staff, [owner])
    ).rejects.toThrow()
  })
})
