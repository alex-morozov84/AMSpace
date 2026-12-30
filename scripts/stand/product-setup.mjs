import { amspaceProfiles, financeProfiles } from './amspace-profiles.mjs'

const owner = 'amspace-owner@e2e.amcore.test'
export const operatorEmail = 'amspace-operator@e2e.amcore.test'
export const guestEmail = 'amspace-guest@e2e.amcore.test'
const draft = 'amspace-draft@e2e.amcore.test'
const finance = ['finance-user@e2e.amcore.test', 'finance-no-access@e2e.amcore.test']

function fields(value, ...names) {
  return (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === names.length &&
    names.every((key) => Object.hasOwn(value, key))
  )
}

async function verifiedOwner(m, id, query) {
  const match = await query(
    m,
    `SELECT id FROM core.users WHERE "emailCanonical"=:'email' AND "emailVerified";`,
    { email: owner }
  )
  return match.trim() === id
}

async function grant(m, input, query) {
  if (!fields(input, 'organizationId', 'userId')) return
  const { organizationId, userId } = input
  if (
    ![organizationId, userId].every(
      (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)
    )
  )
    return
  const match = await query(
    m,
    `SELECT b."organizationId" FROM core.organization_bootstrap_results b
    JOIN core.org_members m ON m.id=b."memberId" AND m."organizationId"=b."organizationId" AND m."userId"=b."userId"
    JOIN core.users u ON u.id=m."userId" AND u."emailVerified" AND u."emailCanonical"=:'owner'
    JOIN core.member_roles g ON g.id=b."adminGrantId" AND g."memberId"=m.id
    JOIN core.roles r ON r.id=g."roleId" AND r.id=b."adminRoleId"
    WHERE b.key='initial-organization' AND b."userId"=:'user_id'
    AND r."isSystem" AND r.name='ADMIN' AND r."organizationId" IS NULL;`,
    { owner, user_id: userId }
  )
  if (match.trim() === organizationId)
    return ['portal-roles', '--organization-id', organizationId, '--user-id', userId]
}

export async function productSetupRequest(m, use, request, query) {
  const profile = m.fixtureProfile
  if (!amspaceProfiles.includes(profile) || !m.productStand?.capture) return
  if (use === 'mail') return fields(request, 'to') && request.to === guestEmail
  const test = use === 'e2e'
  if (m.productStand.use !== use || !['e2e', 'local', 'preview'].includes(use)) return
  if (profile !== 'amspace-t001' && use !== 'preview') return
  const accounts = [
    owner,
    ...(test ? [draft] : m.mobileNames && m.consoleEnabled ? [operatorEmail] : []),
  ]
  if (fields(request, 'to'))
    return (
      accounts.includes(request.to) ||
      (test && request.to === guestEmail) ||
      (financeProfiles.includes(profile) && finance.includes(request.to))
    )
  if (fields(request, 'command')) return request.command === 'status' && !test
  if (!fields(request, 'command', 'input')) return
  const { command, input } = request
  if (command === 'prepare-account') return fields(input, 'email') && accounts.includes(input.email)
  if (command === 'bootstrap' && fields(input, 'name', 'slug', 'adminUserId'))
    return (
      input.name === 'AMSpace' &&
      input.slug === 'amspace' &&
      verifiedOwner(m, input.adminUserId, query)
    )
  if (command === 'portal-roles') return grant(m, input, query)
}
