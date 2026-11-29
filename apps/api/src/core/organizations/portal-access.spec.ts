import { assertPortalRoleChanges, portalRoleId, readPortalAccess } from './portal-access.service.js'

const org = 'portal-org'
const owner = portalRoleId(org, 'owner')
const finance = portalRoleId(org, 'finance')

function membership(ids: string[], organizationId = org) {
  return {
    orgMember: {
      findUnique: jest.fn().mockResolvedValue({
        roles: ids.map((id) => ({ role: { id, organizationId, isSystem: true } })),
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

  it('allows the owner to change applications and protects the ownership grant', async () => {
    await expect(
      assertPortalRoleChanges(membership([owner]), org, 'owner', [finance])
    ).resolves.toBeUndefined()
    await expect(
      assertPortalRoleChanges(membership([finance]), org, 'guest', [finance])
    ).rejects.toThrow()
    await expect(
      assertPortalRoleChanges(membership([owner]), org, 'owner', [owner])
    ).rejects.toThrow()
  })
})
